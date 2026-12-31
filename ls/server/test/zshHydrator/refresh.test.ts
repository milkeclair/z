import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { directivesOf } from '../../src/zshHydrator/directivesOf';
import { documentationOf } from '../../src/zshHydrator/documentationOf';
import { refreshZshHydrator } from '../../src/zshHydrator/hydrator';
import { createShellDocument } from '../support/shellDocument';
import { createTemporaryDirectories } from '../support/tempDirectories';

import { denyStat } from './statFixture';

const temporaryDirectories = createTemporaryDirectories();

function createHydrationFixture(): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'z-hydrator-test-'));
  temporaryDirectories.track(root);

  return root;
}

afterEach(() => {
  vi.restoreAllMocks();
  temporaryDirectories.cleanup();
});

/** 指定ファイルのstat直前に、一度だけ走査中のファイル状態を変更する。 */
function beforeFirstStat(file: string, mutation: () => void) {
  const originalStat = fs.statSync;
  const mutate = vi.fn(mutation);
  vi.spyOn(fs, 'statSync').mockImplementation((...args) => {
    if (args[0] === file && mutate.mock.calls.length === 0) {
      mutate();
    }

    return originalStat(...args);
  });

  return mutate;
}

/** statの後、実際のファイル読取直前に置換を発生させる。 */
function beforeFirstRead(file: string, mutation: () => void) {
  const originalRead = fs.readFileSync;
  const mutate = vi.fn(mutation);

  vi.spyOn(fs, 'readFileSync').mockImplementation((...args) => {
    if (args[0] === file && mutate.mock.calls.length === 0) {
      mutate();
    }

    return originalRead(...args);
  });

  return mutate;
}

function replaceWithDirectory(file: string): void {
  fs.unlinkSync(file);
  fs.mkdirSync(file);
}

function replaceWithFile(parent: string, child: string): void {
  fs.unlinkSync(child);
  fs.rmdirSync(parent);
  fs.writeFileSync(parent, 'replaced');
}

/** 最初のファイルのstatを契機に、後続のファイルを変更できる走査入力。 */
function changingFileFixture(parentDirectory = '') {
  const root = createHydrationFixture();
  const firstFile = path.join(root, 'a.zsh');
  const parent = path.join(root, parentDirectory);
  const changedFile = path.join(parent, 'b.zsh');

  fs.mkdirSync(parent, { recursive: true });
  fs.writeFileSync(firstFile, 'first() { : }\n');
  fs.writeFileSync(changedFile, 'removed() { : }\n');

  return { root, firstFile, parent, changedFile };
}

function expectOnlyFirst(result: ReturnType<typeof refreshZshHydrator>): void {
  expect([...result.files.keys()]).toEqual(['a.zsh']);
  expect([...result.diskPaths]).toEqual(['a.zsh']);
  expect(result.files.get('a.zsh')?.indexes.definitions[0]?.syntax.header.names[0]?.raw).toBe(
    'first',
  );
}

/** ディスク上の引数契約を、未保存バッファの引数と制御コメントで上書きした状態。 */
function openUnsavedFixture() {
  const root = createHydrationFixture();
  fs.writeFileSync(path.join(root, 'sample.zsh'), '# $1: disk\nhelper() { : }\n');
  const first = refreshZshHydrator({ projectRoot: root, documents: [] });
  const opened = createShellDocument({
    root,
    file: 'sample.zsh',
    version: 1,
    content: '# $name?: unsaved\nhelper() { : } # zls: ignore\n',
  });
  const live = refreshZshHydrator({ previous: first, projectRoot: root, documents: [opened] });
  const entry = live.files.get('sample.zsh');

  expect(entry).toBeDefined();

  if (!entry) {
    throw new Error('entry required');
  }

  return { root, opened, live, entry };
}

describe('refreshZshHydrator', () => {
  describe('走査中にファイルを読めなくなる場合', () => {
    test('stat後にディレクトリへ置き換わったファイルも除外する', () => {
      const root = createHydrationFixture();
      const file = path.join(root, 'sample.zsh');
      fs.writeFileSync(file, 'helper() { : }\n');
      const replaceFile = beforeFirstRead(file, replaceWithDirectory.bind(null, file));

      const result = refreshZshHydrator({ projectRoot: root, documents: [] });

      expect(replaceFile).toHaveBeenCalledOnce();
      expect(result.files.size).toBe(0);
      expect(result.diskPaths.size).toBe(0);
    });

    test('読み取り権限などのI/Oエラーを呼び出し元へ返す', () => {
      const root = createHydrationFixture();
      const file = path.join(root, 'sample.zsh');
      fs.writeFileSync(file, 'helper() { : }\n');
      const denied = Object.assign(new Error('permission denied'), { code: 'EACCES' });
      denyStat(file, denied);

      expect(refreshZshHydrator.bind(null, { projectRoot: root, documents: [] })).toThrow(denied);
    });

    test('走査中に削除されたファイルを除外する', () => {
      const { root, firstFile, changedFile } = changingFileFixture();
      const removeFile = beforeFirstStat(firstFile, fs.unlinkSync.bind(fs, changedFile));

      const result = refreshZshHydrator({ projectRoot: root, documents: [] });

      expect(removeFile).toHaveBeenCalledOnce();
      expectOnlyFirst(result);
    });
  });
});

describe('refreshZshHydrator', () => {
  describe('走査中に親ディレクトリが変化する場合', () => {
    test('走査中に親がファイルへ置換された項目を除外する', () => {
      const { root, firstFile, parent, changedFile } = changingFileFixture('directory');
      const removeFile = beforeFirstStat(
        firstFile,
        replaceWithFile.bind(null, parent, changedFile),
      );

      const result = refreshZshHydrator({ projectRoot: root, documents: [] });

      expect(removeFile).toHaveBeenCalledOnce();
      expectOnlyFirst(result);
    });

    test('走査中にディレクトリへ置換された項目を除外する', () => {
      const { root, firstFile, changedFile } = changingFileFixture();
      const removeFile = beforeFirstStat(firstFile, replaceWithDirectory.bind(null, changedFile));

      const result = refreshZshHydrator({ projectRoot: root, documents: [] });

      expect(removeFile).toHaveBeenCalledOnce();
      expectOnlyFirst(result);
    });
  });
});

describe('refreshZshHydrator', () => {
  describe('同じ版の文書を受け取る場合', () => {
    test('同じversionと長さで開き直した文書も内容が変われば再解析する', () => {
      const root = createHydrationFixture();
      const first = refreshZshHydrator({
        previous: refreshZshHydrator({ projectRoot: root, documents: [] }),
        projectRoot: root,
        documents: [
          createShellDocument({ root, file: 'sample.zsh', version: 1, content: 'first() { : }\n' }),
        ],
      });
      const next = refreshZshHydrator({
        previous: first,
        projectRoot: root,
        documents: [
          createShellDocument({ root, file: 'sample.zsh', version: 1, content: 'other() { : }\n' }),
        ],
      });

      expect(
        next.files.get('sample.zsh')?.indexes.definitions[0]?.syntax.header.names[0]?.raw,
      ).toBe('other');
      expect(next.files.get('sample.zsh')).not.toBe(first.files.get('sample.zsh'));
      expect(
        first.files.get('sample.zsh')?.indexes.definitions[0]?.syntax.header.names[0]?.raw,
      ).toBe('first');
      const unchanged = refreshZshHydrator({
        previous: next,
        projectRoot: root,
        documents: [
          createShellDocument({ root, file: 'sample.zsh', version: 1, content: 'other() { : }\n' }),
        ],
      });

      expect(unchanged.files.get('sample.zsh')).toBe(next.files.get('sample.zsh'));
    });
  });
});

describe('refreshZshHydrator', () => {
  describe('ルートを参照できない場合', () => {
    test('project未選択の空状態でも解釈設定を次のrefreshへ引き継ぐ', () => {
      const root = createHydrationFixture();
      fs.writeFileSync(path.join(root, 'sample.zsh'), 'helper() { : } # custom: ignore\n');
      const empty = refreshZshHydrator({
        projectRoot: '',
        documents: [],
        options: { directiveNamespaces: ['custom'] },
      });

      expect(empty.options.directiveNamespaces).toEqual(['custom']);
      const next = refreshZshHydrator({ previous: empty, projectRoot: root, documents: [] });

      expect(
        next.files.get('sample.zsh')?.analysis.ast.comments.flatMap(directivesOf),
      ).toHaveLength(1);
    });

    test('存在しないprojectルートでも開いている文書を解析する', () => {
      const root = path.join(createHydrationFixture(), 'missing');
      const document = createShellDocument({
        root,
        file: 'unsaved.zsh',
        version: 1,
        content: 'helper() { : }\n',
      });

      const result = refreshZshHydrator({ projectRoot: root, documents: [document] });

      expect([...result.files.keys()]).toEqual(['unsaved.zsh']);
      expect(result.diskPaths.size).toBe(0);
      expect(result.files.get('unsaved.zsh')?.sourceFile).toBe(path.join(root, 'unsaved.zsh'));
    });
  });
});

describe('refreshZshHydrator', () => {
  describe('隠しパスを走査する場合', () => {
    test('隠しファイルと隠しディレクトリ内のdisk文書も読み込む', () => {
      const root = createHydrationFixture();
      fs.mkdirSync(path.join(root, '.config'));
      fs.mkdirSync(path.join(root, '.git'));
      fs.mkdirSync(path.join(root, '.config', '.git'));
      fs.mkdirSync(path.join(root, 'node_modules'));
      fs.writeFileSync(path.join(root, '.hidden.zsh'), 'hidden() { : }\n');
      fs.writeFileSync(path.join(root, '.config', 'sample.zsh'), 'configured() { : }\n');
      fs.writeFileSync(
        path.join(root, '.config', '.git', 'ignored.zsh'),
        'nested_git_ignored() { : }\n',
      );
      fs.writeFileSync(path.join(root, '.git', 'ignored.zsh'), 'git_ignored() { : }\n');
      fs.writeFileSync(
        path.join(root, 'node_modules', 'ignored.zsh'),
        'dependency_ignored() { : }\n',
      );

      expect(
        [...refreshZshHydrator({ projectRoot: root, documents: [] }).files.keys()].toSorted(),
      ).toEqual(['.config/sample.zsh', '.hidden.zsh']);
    });
  });
});

describe('refreshZshHydrator', () => {
  describe('ディスク上の変更を判定する場合', () => {
    test('同じsizeとmtimeに戻したdiskの編集も再解析する', () => {
      const root = createHydrationFixture();
      const file = path.join(root, 'sample.zsh');
      fs.writeFileSync(file, 'first() { : }\n');
      const originalTimestamp = 1700000000;
      fs.utimesSync(file, originalTimestamp, originalTimestamp);
      const first = refreshZshHydrator({ projectRoot: root, documents: [] });
      const stat = fs.statSync(file);
      fs.writeFileSync(file, 'other() { : }\n');
      fs.utimesSync(file, stat.atime, stat.mtime);

      expect(fs.statSync(file).mtimeMs).toBe(stat.mtimeMs);
      expect(fs.statSync(file).size).toBe(stat.size);
      const next = refreshZshHydrator({ previous: first, projectRoot: root, documents: [] });

      expect(
        next.files.get('sample.zsh')?.indexes.definitions[0]?.syntax.header.names[0]?.raw,
      ).toBe('other');
      expect(next.files.get('sample.zsh')).not.toBe(first.files.get('sample.zsh'));
    });

    test('変更のないdiskファイルのASTを再利用し、削除ファイルを除去する', () => {
      const root = createHydrationFixture();
      fs.writeFileSync(path.join(root, 'sample.zsh'), '# $1: disk\nhelper() { : }\n');
      const first = refreshZshHydrator({ projectRoot: root, documents: [] });
      const again = refreshZshHydrator({ previous: first, projectRoot: root, documents: [] });

      expect(again.files.get('sample.zsh')).toBe(first.files.get('sample.zsh'));
      fs.unlinkSync(path.join(root, 'sample.zsh'));
      const removed = refreshZshHydrator({ previous: again, projectRoot: root, documents: [] });

      expect(removed.files.size).toBe(0);
      expect(first.files.size).toBe(1);
    });
  });
});

describe('refreshZshHydrator', () => {
  describe('未保存のテキストを優先する場合', () => {
    test('未保存テキストを優先し、版変更で古い付加情報を置き換える', () => {
      const { root, opened, live, entry } = openUnsavedFixture();

      expect(documentationOf(entry.indexes.definitions[0])?.parameters).toMatchObject([
        { parameter: { kind: 'named', name: 'name', optional: true } },
      ]);
      expect(entry.analysis.ast.comments.flatMap(directivesOf)).toHaveLength(1);
      expect(
        refreshZshHydrator({ previous: live, projectRoot: root, documents: [opened] }).files.get(
          'sample.zsh',
        ),
      ).toBe(entry);
      const edited = createShellDocument({
        root,
        file: 'sample.zsh',
        version: 2,
        content: 'helper() { : }\n',
      });
      const refreshed = refreshZshHydrator({
        previous: live,
        projectRoot: root,
        documents: [edited],
      });
      const next = refreshed.files.get('sample.zsh');

      if (!next) {
        throw new Error('entry required');
      }

      expect(next.analysis.ast).not.toBe(entry.analysis.ast);
      expect(documentationOf(next.indexes.definitions[0])).toBeNull();
      expect(next.analysis.ast.comments).toEqual([]);
      expect(entry.analysis.ast.comments.flatMap(directivesOf)).toHaveLength(1);
      const closed = refreshZshHydrator({ previous: refreshed, projectRoot: root, documents: [] });

      const disk = closed.files.get('sample.zsh');

      if (!disk) {
        throw new Error('disk entry required');
      }

      expect(disk.fingerprint.kind).toBe('disk');
      expect(documentationOf(disk.indexes.definitions[0])?.parameters).toMatchObject([
        { parameter: { kind: 'positional', description: 'disk' } },
      ]);
    });
  });
});

describe('refreshZshHydrator', () => {
  describe('新しい文書を開く場合', () => {
    test('新規bufferとdot名を扱い、project外の文書を除外する', () => {
      const root = createHydrationFixture();
      const initialProject = refreshZshHydrator({ projectRoot: root, documents: [] });
      const result = refreshZshHydrator({
        previous: initialProject,
        projectRoot: root,
        documents: [
          createShellDocument({
            root,
            file: '..helper.zsh',
            version: 1,
            content: 'helper() { : }\n',
          }),
          createShellDocument({
            root,
            file: 'new.zsh',
            version: 1,
            content: 'new_function() { : }\n',
          }),
          createShellDocument({
            root: path.dirname(root),
            file: 'outside.zsh',
            version: 1,
            content: 'outside() { : }\n',
          }),
        ],
      });

      expect([...result.files.keys()].toSorted()).toEqual(['..helper.zsh', 'new.zsh']);
      expect(result.diskPaths.size).toBe(0);
      expect(initialProject.files.size).toBe(0);
    });
  });
});

describe('refreshZshHydrator', () => {
  describe('解釈設定を変更する場合', () => {
    test('解釈設定の変更でdiskとbufferの付加情報を再生成する', () => {
      const root = createHydrationFixture();
      const content = 'helper() { : } # custom: ignore\n';
      fs.writeFileSync(path.join(root, 'disk.zsh'), content);
      const opened = createShellDocument({ root, file: 'buffer.zsh', version: 1, content });
      const first = refreshZshHydrator({
        previous: refreshZshHydrator({ projectRoot: root, documents: [] }),
        projectRoot: root,
        documents: [opened],
      });
      const next = refreshZshHydrator({
        previous: first,
        projectRoot: root,
        documents: [opened],
        options: { directiveNamespaces: ['custom'] },
      });

      for (const name of ['disk.zsh', 'buffer.zsh']) {
        const entry = next.files.get(name);

        if (!entry) {
          throw new Error('entry required');
        }

        expect(entry).not.toBe(first.files.get(name));
        expect(entry.analysis.ast.comments.flatMap(directivesOf)).toHaveLength(1);
      }
    });
  });
});

describe('refreshZshHydrator', () => {
  describe('設定変更後に再解析する場合', () => {
    test('解釈設定を変更しても保存済みファイルより開いたbufferを優先する', () => {
      const root = createHydrationFixture();
      const file = 'sample.zsh';
      fs.writeFileSync(path.join(root, file), 'disk() { : }\n');
      const opened = createShellDocument({
        root,
        file,
        version: 1,
        content: 'buffer() { : } # custom: ignore\n',
      });
      const previous = refreshZshHydrator({ projectRoot: root, documents: [opened] });

      const next = refreshZshHydrator({
        previous,
        projectRoot: root,
        documents: [opened],
        options: { directiveNamespaces: ['custom'] },
        changedPaths: [],
      });
      const entry = next.files.get(file);

      expect(entry?.indexes.definitions[0]?.syntax.header.names[0]?.raw).toBe('buffer');
      expect(entry?.analysis.ast.comments.flatMap(directivesOf)).toHaveLength(1);
      expect(entry?.fingerprint.kind).toBe('document');
    });
  });
});
