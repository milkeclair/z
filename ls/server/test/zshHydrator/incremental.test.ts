import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, test, vi } from 'vitest';
import type { TextDocument } from 'vscode-languageserver-textdocument';
import { refreshZshHydrator, type ZshHydrator } from '../../src/zshHydrator/hydrator';
import { createShellDocument } from '../support/shellDocument';
import { createTemporaryDirectories } from '../support/tempDirectories';

import { denyStat } from './statFixture';

const temporaryDirectories = createTemporaryDirectories();

function createHydrationFixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'z-hydrator-diff-'));
  temporaryDirectories.track(root);

  return root;
}

function writeProjectFile({
  root,
  file,
  content,
}: {
  readonly root: string;
  readonly file: string;
  readonly content: string;
}) {
  const filename = path.join(root, file);
  fs.mkdirSync(path.dirname(filename), { recursive: true });
  fs.writeFileSync(filename, content);
}

function expectScanParity(snapshot: ZshHydrator, documents: readonly TextDocument[] = []) {
  const fresh = refreshZshHydrator({
    projectRoot: snapshot.projectRoot,
    documents,
    options: snapshot.options,
  });

  expect([...snapshot.files.keys()]).toEqual([...fresh.files.keys()]);
  expect([...snapshot.diskPaths].toSorted()).toEqual([...fresh.diskPaths].toSorted());

  for (const [filename, entry] of snapshot.files) {
    expect(entry).toEqual(fresh.files.get(filename));
  }
}

afterEach(() => {
  vi.restoreAllMocks();
  temporaryDirectories.cleanup();
});

function requestedPaths(calls: readonly (readonly unknown[])[]): readonly unknown[] {
  return calls.map(([filename]) => filename);
}

describe('refreshZshHydrator', () => {
  describe('文書の編集だけを反映する場合', () => {
    test('buffer編集だけならdiskを走査せず、他ファイルのASTを共有する', () => {
      const root = createHydrationFixture();
      writeProjectFile({ root, file: 'a.zsh', content: 'first() { : }\n' });
      writeProjectFile({ root, file: 'b.zsh', content: 'second() { : }\n' });
      const previous = refreshZshHydrator({ projectRoot: root, documents: [] });
      const opened = createShellDocument({
        root,
        file: 'a.zsh',
        version: 1,
        content: 'edited() { : }\n',
      });
      const stat = vi.spyOn(fs, 'statSync');
      const directories = vi.spyOn(fs, 'readdirSync');
      const next = refreshZshHydrator({
        previous,
        projectRoot: root,
        documents: [opened],
        changedPaths: [],
      });

      expect(stat).not.toHaveBeenCalled();
      expect(directories).not.toHaveBeenCalled();
      expect(next.files.get('a.zsh')?.indexes.definitions[0]?.syntax.header.names[0]?.raw).toBe(
        'edited',
      );
      expect(next.files.get('b.zsh')).toBe(previous.files.get('b.zsh'));
      expect(
        refreshZshHydrator({
          previous: next,
          projectRoot: root,
          documents: [opened],
          changedPaths: [],
        }),
      ).toBe(next);
      expectScanParity(next, [opened]);
    });
  });
});

describe('refreshZshHydrator', () => {
  describe('既存ファイルの更新通知を受ける場合', () => {
    test('通知されたdiskだけstat/readし、ASTと変更前の状態を保持する', () => {
      const root = createHydrationFixture();
      writeProjectFile({ root, file: 'a.zsh', content: 'first() { : }\n' });
      writeProjectFile({ root, file: 'b.zsh', content: 'second() { : }\n' });
      const previous = refreshZshHydrator({ projectRoot: root, documents: [] });
      writeProjectFile({ root, file: 'a.zsh', content: 'changed() { : }\n' });
      const stat = vi.spyOn(fs, 'statSync');
      const read = vi.spyOn(fs, 'readFileSync');
      const directories = vi.spyOn(fs, 'readdirSync');
      const next = refreshZshHydrator({
        previous,
        projectRoot: root,
        documents: [],
        changedPaths: ['a.zsh', path.join(root, 'a.zsh')],
      });

      expect(requestedPaths(stat.mock.calls)).toEqual([path.join(root, 'a.zsh')]);
      expect(requestedPaths(read.mock.calls)).toEqual([path.join(root, 'a.zsh')]);
      expect(directories).not.toHaveBeenCalled();
      expect(next.files.get('b.zsh')).toBe(previous.files.get('b.zsh'));
      expect(previous.files.get('a.zsh')?.indexes.definitions[0]?.syntax.header.names[0]?.raw).toBe(
        'first',
      );
      expect(next.files.get('a.zsh')?.indexes.definitions[0]?.syntax.header.names[0]?.raw).toBe(
        'changed',
      );
      expectScanParity(next);
    });
  });
});

describe('refreshZshHydrator', () => {
  describe('ファイルの構成が変わる場合', () => {
    test('作成・削除・renameを最終disk状態から反映し、順不同通知でも全走査と一致する', () => {
      const root = createHydrationFixture();
      writeProjectFile({ root, file: 'z.zsh', content: 'last() { : }\n' });
      writeProjectFile({ root, file: 'old.zsh', content: 'old() { : }\n' });
      const previous = refreshZshHydrator({ projectRoot: root, documents: [] });
      fs.renameSync(path.join(root, 'old.zsh'), path.join(root, 'a.zsh'));
      writeProjectFile({ root, file: 'b.zsh', content: 'added() { : }\n' });
      const next = refreshZshHydrator({
        previous,
        projectRoot: root,
        documents: [],
        changedPaths: ['b.zsh', 'old.zsh', 'a.zsh', 'b.zsh'],
      });

      expect([...next.files.keys()]).toEqual(['a.zsh', 'b.zsh', 'z.zsh']);
      expectScanParity(next);

      expect(
        refreshZshHydrator({
          previous: next,
          projectRoot: root,
          documents: [],
          changedPaths: ['old.zsh', 'b.zsh'],
        }),
      ).toBe(next);
    });
  });
});

describe('refreshZshHydrator', () => {
  describe('未保存の文書とディスクが異なる場合', () => {
    test('ディスクが変更されても未保存文書を優先する', () => {
      const root = createHydrationFixture();
      writeProjectFile({ root, file: 'file.zsh', content: 'disk() { : }\n' });
      const opened = createShellDocument({
        root,
        file: 'file.zsh',
        version: 1,
        content: 'live() { : }\n',
      });
      const previous = refreshZshHydrator({
        previous: refreshZshHydrator({ projectRoot: root, documents: [] }),
        projectRoot: root,
        documents: [opened],
        changedPaths: [],
      });

      writeProjectFile({ root, file: 'file.zsh', content: 'saved() { : }\n' });

      const next = refreshZshHydrator({
        previous,
        projectRoot: root,
        documents: [opened],
        changedPaths: ['file.zsh'],
      });

      expect(next.files.get('file.zsh')).toBe(previous.files.get('file.zsh'));
      expectScanParity(next, [opened]);
      const closed = refreshZshHydrator({
        previous: next,
        projectRoot: root,
        documents: [],
        changedPaths: [],
      });

      expect(
        closed.files.get('file.zsh')?.indexes.definitions[0]?.syntax.header.names[0]?.raw,
      ).toBe('saved');
      expectScanParity(closed);
    });
  });
});

describe('refreshZshHydrator', () => {
  describe('開いたファイルが削除される場合', () => {
    test('ディスクから削除されても未保存文書を優先する', () => {
      const root = createHydrationFixture();
      writeProjectFile({ root, file: 'file.zsh', content: 'disk() { : }\n' });
      const opened = createShellDocument({
        root,
        file: 'file.zsh',
        version: 1,
        content: 'live() { : }\n',
      });
      const previous = refreshZshHydrator({
        previous: refreshZshHydrator({ projectRoot: root, documents: [] }),
        projectRoot: root,
        documents: [opened],
        changedPaths: [],
      });

      fs.unlinkSync(path.join(root, 'file.zsh'));

      const next = refreshZshHydrator({
        previous,
        projectRoot: root,
        documents: [opened],
        changedPaths: ['file.zsh'],
      });

      expect(next.files.get('file.zsh')).toBe(previous.files.get('file.zsh'));
      expectScanParity(next, [opened]);
      const closed = refreshZshHydrator({
        previous: next,
        projectRoot: root,
        documents: [],
        changedPaths: [],
      });

      expect(
        closed.files.get('file.zsh')?.indexes.definitions[0]?.syntax.header.names[0]?.raw,
      ).toBeUndefined();
      expectScanParity(closed);
    });
  });
});

describe('refreshZshHydrator', () => {
  describe('ファイルがディレクトリに置き換わる場合', () => {
    test('ディスクがディレクトリへ置換されても未保存文書を優先する', () => {
      const root = createHydrationFixture();
      writeProjectFile({ root, file: 'file.zsh', content: 'disk() { : }\n' });
      const opened = createShellDocument({
        root,
        file: 'file.zsh',
        version: 1,
        content: 'live() { : }\n',
      });
      const previous = refreshZshHydrator({
        previous: refreshZshHydrator({ projectRoot: root, documents: [] }),
        projectRoot: root,
        documents: [opened],
        changedPaths: [],
      });

      fs.unlinkSync(path.join(root, 'file.zsh'));

      fs.mkdirSync(path.join(root, 'file.zsh'));

      const next = refreshZshHydrator({
        previous,
        projectRoot: root,
        documents: [opened],
        changedPaths: ['file.zsh'],
      });

      expect(next.files.get('file.zsh')).toBe(previous.files.get('file.zsh'));
      expectScanParity(next, [opened]);
      const closed = refreshZshHydrator({
        previous: next,
        projectRoot: root,
        documents: [],
        changedPaths: [],
      });

      expect(
        closed.files.get('file.zsh')?.indexes.definitions[0]?.syntax.header.names[0]?.raw,
      ).toBeUndefined();
      expectScanParity(closed);
    });
  });
});

describe('refreshZshHydrator', () => {
  describe('ディスクにない文書を開く場合', () => {
    test('buffer-only文書の保存でdisk順序へ移し、未通知のdisk文書もopen時に対象だけ確認する', () => {
      const root = createHydrationFixture();
      writeProjectFile({ root, file: 'z.zsh', content: 'same() { : }\n' });
      const initial = refreshZshHydrator({ projectRoot: root, documents: [] });
      const opened = createShellDocument({
        root,
        file: 'a.zsh',
        version: 1,
        content: 'same() { : }\n',
      });
      const live = refreshZshHydrator({
        previous: initial,
        projectRoot: root,
        documents: [opened],
        changedPaths: [],
      });

      expect([...live.files.keys()]).toEqual(['z.zsh', 'a.zsh']);
      writeProjectFile({ root, file: 'a.zsh', content: opened.getText() });
      const saved = refreshZshHydrator({
        previous: live,
        projectRoot: root,
        documents: [opened],
        changedPaths: ['a.zsh'],
      });

      expect([...saved.files.keys()]).toEqual(['a.zsh', 'z.zsh']);
      expect(saved.files.get('a.zsh')).toBe(live.files.get('a.zsh'));
      expectScanParity(saved, [opened]);
      writeProjectFile({ root, file: 'new.zsh', content: 'new_disk() { : }\n' });
      const additional = createShellDocument({
        root,
        file: 'new.zsh',
        version: 1,
        content: 'new_live() { : }\n',
      });
      const next = refreshZshHydrator({
        previous: saved,
        projectRoot: root,
        documents: [opened, additional],
        changedPaths: [],
      });
      expectScanParity(next, [opened, additional]);
    });
  });
});

describe('refreshZshHydrator', () => {
  describe('ルート自体がリンクである場合', () => {
    test('明示したprojectルートのリンクはたどり、文書のパスには指定時の名前を使う', () => {
      const fixture = createHydrationFixture();
      const physical = path.join(fixture, 'physical');
      const projectRoot = path.join(fixture, 'project');
      const file = path.join('nested', 'helper.zsh');
      writeProjectFile({ root: physical, file, content: 'helper() { : }\n' });
      fs.symlinkSync(physical, projectRoot, 'junction');
      fs.symlinkSync(path.join(physical, 'nested'), path.join(physical, 'linked'), 'junction');

      const previous = refreshZshHydrator({ projectRoot, documents: [] });

      expect(previous.projectRoot).toBe(projectRoot);
      expect([...previous.files.keys()]).toEqual([file]);
      expect(previous.files.get(file)?.sourceFile).toBe(path.join(projectRoot, file));
      expect([...previous.diskPaths]).toEqual([file]);

      const next = refreshZshHydrator({
        previous,
        projectRoot,
        documents: [],
        changedPaths: [file],
      });

      expect(next).toBe(previous);
      expectScanParity(next);
    });
  });
});

describe('refreshZshHydrator', () => {
  describe('配下にリンクがある場合', () => {
    test('リンク先のディレクトリは差分通知からも重複して索引化しない', () => {
      const root = createHydrationFixture();
      const file = path.join('physical', 'helper.zsh');
      const alias = path.join('linked', 'helper.zsh');
      writeProjectFile({ root, file, content: 'helper() { : }\n' });
      fs.symlinkSync(path.join(root, 'physical'), path.join(root, 'linked'), 'junction');
      const previous = refreshZshHydrator({ projectRoot: root, documents: [] });

      const next = refreshZshHydrator({
        previous,
        projectRoot: root,
        documents: [],
        changedPaths: [alias],
      });

      expect([...next.files.keys()]).toEqual([file]);
      expect([...next.diskPaths]).toEqual([file]);
      expect(next).toBe(previous);
      expectScanParity(next);
    });
  });
});

describe('refreshZshHydrator', () => {
  describe('リンク先の文書を開く場合', () => {
    test('リンク先でも開いている文書は解析し、閉じた時はディスク索引に残さない', () => {
      const root = createHydrationFixture();
      const file = path.join('physical', 'helper.zsh');
      const alias = path.join('linked', 'helper.zsh');
      writeProjectFile({ root, file, content: 'helper() { : }\n' });
      fs.symlinkSync(path.join(root, 'physical'), path.join(root, 'linked'), 'junction');

      const document = createShellDocument({
        root,
        file: alias,
        version: 1,
        content: 'edited() { : }\n',
      });
      const previous = refreshZshHydrator({ projectRoot: root, documents: [] });

      const opened = refreshZshHydrator({
        previous,
        projectRoot: root,
        documents: [document],
        changedPaths: [alias],
      });

      expect(opened.files.get(alias)?.fingerprint.kind).toBe('document');
      expect(opened.diskPaths.has(alias)).toBe(false);
      expectScanParity(opened, [document]);

      const closed = refreshZshHydrator({
        previous: opened,
        projectRoot: root,
        documents: [],
        changedPaths: [],
      });

      expect([...closed.files.keys()]).toEqual([file]);
      expect([...closed.diskPaths]).toEqual([file]);
      expectScanParity(closed);
    });
  });
});

describe('refreshZshHydrator', () => {
  describe('パスの大文字小文字が異なる場合', () => {
    test('拡張子と除外ディレクトリの大文字小文字を全走査と差分照合で同じように扱う', () => {
      const root = createHydrationFixture();
      const previous = refreshZshHydrator({ projectRoot: root, documents: [] });

      const uppercaseExtension = 'ignored.ZSH';
      const uppercaseGit = path.join('.GIT', 'helper.zsh');
      const uppercaseDependencies = path.join('NODE_MODULES', 'helper.zsh');
      const changedPaths = [uppercaseExtension, uppercaseGit, uppercaseDependencies, 'shell.zsh'];

      for (const file of changedPaths) {
        writeProjectFile({ root, file, content: 'helper() { : }\n' });
      }

      const next = refreshZshHydrator({
        previous,
        projectRoot: root,
        documents: [],
        changedPaths,
      });

      expect([...next.files.keys()]).toEqual([uppercaseGit, uppercaseDependencies, 'shell.zsh']);
      expectScanParity(next);
    });
  });
});

describe('refreshZshHydrator', () => {
  describe('走査対象外のパスを通知する場合', () => {
    test('hiddenパスを含め、git・依存・project外・対象外拡張子のdisk通知を除外する', () => {
      const root = createHydrationFixture();
      const previous = refreshZshHydrator({ projectRoot: root, documents: [] });

      for (const file of [
        '.hidden.zsh',
        '.config/helper.zsh',
        '.git/ignored.zsh',
        '.git-copy/helper.zsh',
        'dependencies/node_modules/ignored.zsh',
        'node_modules-copy/helper.zsh',
        'node_modules/ignored.zsh',
        'ignored.txt',
      ]) {
        writeProjectFile({ root, file, content: 'helper() { : }\n' });
      }

      const outside = path.join(path.dirname(root), `${path.basename(root)}-outside.zsh`);
      const stat = vi.spyOn(fs, 'statSync');
      const next = refreshZshHydrator({
        previous,
        projectRoot: root,
        documents: [],
        changedPaths: [
          '.hidden.zsh',
          '.config/helper.zsh',
          '.git/ignored.zsh',
          '.git-copy/helper.zsh',
          'dependencies/node_modules/ignored.zsh',
          'node_modules-copy/helper.zsh',
          'node_modules/ignored.zsh',
          'ignored.txt',
          outside,
        ],
      });

      expect(requestedPaths(stat.mock.calls)).toEqual([
        path.join(root, '.hidden.zsh'),
        path.join(root, '.config/helper.zsh'),
        path.join(root, '.git-copy/helper.zsh'),
        path.join(root, 'node_modules-copy/helper.zsh'),
      ]);
      expect([...next.files.keys()]).toEqual([
        '.config/helper.zsh',
        '.git-copy/helper.zsh',
        '.hidden.zsh',
        'node_modules-copy/helper.zsh',
      ]);
      expectScanParity(next);
    });
  });
});

describe('refreshZshHydrator', () => {
  describe('走査対象外の文書を開く場合', () => {
    test('diskの除外対象でも開いている文書は解析し、閉じたら除外する', () => {
      const root = createHydrationFixture();
      const file = 'node_modules/helper.zsh';
      writeProjectFile({ root, file, content: 'disk() { : }\n' });
      const previous = refreshZshHydrator({ projectRoot: root, documents: [] });
      const opened = createShellDocument({ root, file, version: 1, content: 'live() { : }\n' });
      const next = refreshZshHydrator({
        previous,
        projectRoot: root,
        documents: [opened],
        changedPaths: [file],
      });

      expect(next.files.get(file)?.indexes.definitions[0]?.syntax.header.names[0]?.raw).toBe(
        'live',
      );
      expect(next.diskPaths.has(file)).toBe(false);
      expectScanParity(next, [opened]);

      const closed = refreshZshHydrator({
        previous: next,
        projectRoot: root,
        documents: [],
        changedPaths: [],
      });

      expect(closed.files.has(file)).toBe(false);
      expectScanParity(closed);
    });
  });
});

describe('refreshZshHydrator', () => {
  describe('ルートや解釈設定が変わる場合', () => {
    test('rootまたは解釈設定が変われば空の差分指定でも全体を作り直す', () => {
      const first = createHydrationFixture();
      const second = createHydrationFixture();
      writeProjectFile({ root: first, file: 'first.zsh', content: 'first() { : }\n' });
      writeProjectFile({
        root: second,
        file: 'second.zsh',
        content: 'second() { : } # custom: ignore\n',
      });
      const previous = refreshZshHydrator({ projectRoot: first, documents: [] });
      const moved = refreshZshHydrator({
        previous,
        projectRoot: second,
        documents: [],
        changedPaths: [],
      });

      expect([...moved.files.keys()]).toEqual(['second.zsh']);
      const configured = refreshZshHydrator({
        previous: moved,
        projectRoot: second,
        documents: [],
        changedPaths: [],
        options: { directiveNamespaces: ['custom'] },
      });

      expect(configured.files.get('second.zsh')).not.toBe(moved.files.get('second.zsh'));
      expectScanParity(configured);
    });
  });
});

describe('refreshZshHydrator', () => {
  describe('通知先の読み取りに失敗する場合', () => {
    test('通知されたパスの権限エラーを返し、以前の状態はそのまま保持する', () => {
      const root = createHydrationFixture();
      writeProjectFile({ root, file: 'file.zsh', content: 'helper() { : }\n' });
      const previous = refreshZshHydrator({ projectRoot: root, documents: [] });
      const denied = Object.assign(new Error('denied'), { code: 'EACCES' });
      denyStat(path.join(root, 'file.zsh'), denied);

      expect(
        refreshZshHydrator.bind(null, {
          previous,
          projectRoot: root,
          documents: [],
          changedPaths: ['file.zsh'],
        }),
      ).toThrow(denied);
      expect(
        previous.files.get('file.zsh')?.indexes.definitions[0]?.syntax.header.names[0]?.raw,
      ).toBe('helper');
    });
  });
});
