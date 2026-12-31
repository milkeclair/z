import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, describe, expect, test } from 'vitest';
import { refreshFunctionSnapshot } from '../../src/refreshFunctions/main';
import { documentationOf } from '../../src/zshHydrator/documentationOf';
import { createShellDocument } from '../support/shellDocument';
import { createTemporaryDirectories } from '../support/tempDirectories';

const temporaryDirectories = createTemporaryDirectories();

function createSnapshotFixture(files: Readonly<Record<string, string>>): string {
  const root = temporaryDirectories.create('z-file-projection-');

  for (const [file, content] of Object.entries(files)) {
    fs.writeFileSync(path.join(root, file), content);
  }

  return root;
}

afterEach(() => {
  temporaryDirectories.cleanup();
});

describe('projectFunctions', () => {
  describe('関数の説明と宣言位置を編集する場合', () => {
    test('変更した関数の説明・引数・位置だけを更新し、未変更の関数情報を共有する', () => {
      const originalDocs = ['# Old description', '# $1: old argument'];
      const editedDocs = ['', '# New description', '# $2?: next argument'];
      const definition = 'helper() { : }';
      const root = createSnapshotFixture({
        'a.zsh': [...originalDocs, definition, ''].join('\n'),
        'b.zsh': '# Stable description\n# $1: stable argument\nstable() { : }\n',
      });

      const previous = refreshFunctionSnapshot({ projectRoot: root, documents: [] });
      const opened = createShellDocument({
        root,
        file: 'a.zsh',
        version: 1,
        content: [...editedDocs, definition, ''].join('\n'),
      });
      const next = refreshFunctionSnapshot({
        projectRoot: root,
        previous,
        documents: [opened],
        changedPaths: [],
      });

      expect(next.targets.get('helper')?.[0].info).toMatchObject({
        args: [{ kind: 'positional', position: 2, description: 'next argument', optional: true }],
        documentation: { description: 'New description' },
      });
      expect(next.targets.get('helper')?.[0].nameNode.range.start.line).toBe(editedDocs.length);
      expect(next.targets.get('helper')?.[0].definition).not.toBe(
        previous.targets.get('helper')?.[0].definition,
      );
      expect(next.targets.get('stable')?.[0].info.args).toBe(
        previous.targets.get('stable')?.[0].info.args,
      );
      expect(next.targets.get('stable')?.[0].info.documentation).toBe(
        previous.targets.get('stable')?.[0].info.documentation,
      );
      expect(next.targets.get('stable')?.[0]).toBe(previous.targets.get('stable')?.[0]);
      expect(previous.targets.get('helper')?.[0].nameNode.range.start.line).toBe(
        originalDocs.length,
      );
      expect(previous.targets.get('helper')?.[0].info).toMatchObject({
        documentation: { description: 'Old description' },
      });
      const fresh = refreshFunctionSnapshot({ projectRoot: root, documents: [opened] });

      expect(next.targets).toEqual(fresh.targets);
    });
  });
});

describe('projectFunctions', () => {
  describe('同名の定義が別ファイルにある場合', () => {
    test('同名候補を持つファイルを編集しても、別ファイルの候補と以前の配列を変更しない', () => {
      const root = createSnapshotFixture({
        'a.zsh': 'helper() { : }\n',
        'b.zsh': '# $1: second\nhelper() { : }\n',
      });
      const previous = refreshFunctionSnapshot({ projectRoot: root, documents: [] });
      const candidates = previous.targets.get('helper');

      expect(candidates?.length).toBe(2);
      const next = refreshFunctionSnapshot({
        projectRoot: root,
        previous,
        changedPaths: [],
        documents: [
          createShellDocument({ root, file: 'a.zsh', version: 1, content: 'renamed() { : }\n' }),
        ],
      });

      expect(next.targets.get('helper')).toHaveLength(1);
      expect(next.targets.get('helper')?.[0]).toBe(candidates?.[1]);
      expect(previous.targets.get('helper')).toBe(candidates);
      expect(candidates).toMatchObject([
        { location: { displayPath: 'a.zsh' } },
        { location: { displayPath: 'b.zsh' } },
      ]);
      expect([...next.targets.keys()]).toEqual(['renamed', 'helper']);
    });
  });
});

describe('projectFunctions', () => {
  describe('保存した文書を閉じる場合', () => {
    test('保存とcloseで最新のdiskへ戻し、無関係なファイルの投影を共有する', () => {
      const root = createSnapshotFixture({
        'a.zsh': '# Disk\nhelper() { : }\n',
        'b.zsh': 'stable() { : }\n',
      });
      const opened = createShellDocument({
        root,
        file: 'a.zsh',
        version: 1,
        content: '# Buffer\nhelper() { : }\n',
      });
      const previous = refreshFunctionSnapshot({ projectRoot: root, documents: [opened] });
      fs.writeFileSync(path.join(root, 'a.zsh'), '# Saved\nhelper() { : }\n');
      const savedDocument = createShellDocument({
        root,
        file: 'a.zsh',
        version: 2,
        content: '# Saved\nhelper() { : }\n',
      });
      const saved = refreshFunctionSnapshot({
        projectRoot: root,
        previous,
        documents: [savedDocument],
        changedPaths: ['a.zsh'],
      });
      fs.writeFileSync(path.join(root, 'a.zsh'), '\n# Latest disk\nhelper() { : }\n');
      const closed = refreshFunctionSnapshot({
        projectRoot: root,
        previous: saved,
        documents: [],
        changedPaths: [],
      });

      expect(saved.targets.get('helper')?.[0].info.documentation?.description).toBe('Saved');
      expect(closed.targets.get('helper')?.[0].nameNode.range.start.line).toBe(2);
      expect(closed.targets.get('helper')?.[0].info).toMatchObject({
        documentation: { description: 'Latest disk' },
      });
      expect(saved.targets.get('stable')?.[0]).toBe(previous.targets.get('stable')?.[0]);
      expect(closed.targets.get('stable')?.[0]).toBe(previous.targets.get('stable')?.[0]);
      expect(previous.targets.get('helper')?.[0].info.documentation?.description).toBe('Buffer');
      const fresh = refreshFunctionSnapshot({ projectRoot: root, documents: [] });

      expect(closed.targets).toEqual(fresh.targets);
    });
  });
});

describe('projectFunctions', () => {
  describe('一つの定義に複数名がある場合', () => {
    test('複数名を持つ定義を一度だけ変換し、他ファイルの編集で共有する', () => {
      const root = createSnapshotFixture({
        'a.zsh': '# $1: shared argument\nfunction -T first second () { : }\n',
        'b.zsh': 'other() { : }\n',
      });
      const previous = refreshFunctionSnapshot({ projectRoot: root, documents: [] });

      expect([...previous.targets.keys()]).toEqual(['first', 'second', 'other']);
      expect(previous.targets.get('first')?.[0].info).toBe(
        previous.targets.get('second')?.[0].info,
      );
      expect(previous.targets.get('first')?.[0].info.args).toBe(
        previous.targets.get('second')?.[0].info.args,
      );
      expect(previous.targets.get('first')?.[0].info.args).toHaveLength(1);
      const first = previous.targets.get('first')?.[0];

      expect(first).toBeDefined();

      if (!first) {
        throw new Error('first definition is required');
      }

      expect(first.info.args[0]).toBe(documentationOf(first.definition)?.parameters[0].parameter);
      expect(previous.targets.get('first')?.[0].definition).toBe(
        previous.targets.get('second')?.[0].definition,
      );
      const next = refreshFunctionSnapshot({
        projectRoot: root,
        previous,
        changedPaths: [],
        documents: [
          createShellDocument({ root, file: 'b.zsh', version: 1, content: 'edited() { : }\n' }),
        ],
      });

      expect(next.targets.get('first')?.[0]).toBe(previous.targets.get('first')?.[0]);
      expect(next.targets.get('second')?.[0]).toBe(previous.targets.get('second')?.[0]);
      expect([...next.targets.keys()]).toEqual(['first', 'second', 'edited']);
    });
  });
});

describe('projectFunctions', () => {
  describe('ファイル名や構成を変更する場合', () => {
    test('rename・削除・関数の消失で不要な投影を外し、候補を全走査と一致させる', () => {
      const root = createSnapshotFixture({
        'a.zsh': 'first() { : }\n',
        'b.zsh': 'second() { : }\n',
      });
      const previous = refreshFunctionSnapshot({ projectRoot: root, documents: [] });
      const oldFile = previous.hydrator.files.get('a.zsh');

      expect(oldFile).toBeDefined();
      fs.renameSync(path.join(root, 'a.zsh'), path.join(root, 'c.zsh'));
      const renamed = refreshFunctionSnapshot({
        projectRoot: root,
        previous,
        documents: [],
        changedPaths: ['a.zsh', 'c.zsh'],
      });

      expect([...renamed.fileProjections.keys()]).not.toContain(oldFile);
      expect(renamed.fileProjections.size).toBe(2);
      expect([...renamed.targets.entries()]).toMatchObject([
        ['second', [{ location: { displayPath: 'b.zsh' } }]],
        ['first', [{ location: { displayPath: 'c.zsh' } }]],
      ]);
      expect(renamed.targets.get('second')?.[0]).toBe(previous.targets.get('second')?.[0]);
      expect(renamed.targets.get('first')?.[0].location.uri).toBe(
        pathToFileURL(path.join(root, 'c.zsh')).href,
      );
      const fresh = refreshFunctionSnapshot({ projectRoot: root, documents: [] });

      expect(renamed.targets).toEqual(fresh.targets);
      fs.unlinkSync(path.join(root, 'c.zsh'));
      fs.writeFileSync(path.join(root, 'b.zsh'), 'print done\n');
      const removed = refreshFunctionSnapshot({
        projectRoot: root,
        previous: renamed,
        documents: [],
        changedPaths: ['b.zsh', 'c.zsh'],
      });

      expect(removed.fileProjections.size).toBe(0);
      expect(removed.targets.size).toBe(0);
      expect(previous.fileProjections.size).toBe(2);
    });
  });
});

describe('projectFunctions', () => {
  describe('同じ文書を連続で編集する場合', () => {
    test('連続編集でも現在のhydrationだけをキャッシュに保持する', () => {
      const root = createSnapshotFixture({ 'a.zsh': 'helper() { : }\n' });
      const editCount = 20;
      const initial = refreshFunctionSnapshot({ projectRoot: root, documents: [] });
      const history = [initial];

      for (const index of Array.from({ length: editCount }).keys()) {
        const version = index + 1;
        const previous = history[index];
        const next = refreshFunctionSnapshot({
          projectRoot: root,
          previous,
          changedPaths: [],
          documents: [
            createShellDocument({
              root,
              file: 'a.zsh',
              version,
              content: `# edit ${version}\nhelper() { : }\n`,
            }),
          ],
        });

        expect(next.fileProjections.size).toBe(1);
        expect([...next.fileProjections.keys()]).toEqual([...next.hydrator.files.values()]);
        expect([...next.fileProjections.keys()]).not.toContain(
          [...previous.fileProjections.keys()][0],
        );
        expect(previous.fileProjections.size).toBe(1);
        history.push(next);
      }

      for (const index of Array.from({ length: editCount }).keys()) {
        const version = index + 1;
        const revision = history[version];

        expect(revision.targets.get('helper')?.[0].info.documentation?.description).toBe(
          `edit ${version}`,
        );
        expect(revision.fileProjections.size).toBe(1);
        expect([...revision.fileProjections.keys()]).toEqual([...revision.hydrator.files.values()]);
      }
    });
  });
});

describe('projectFunctions', () => {
  describe('異なるルートに同名のファイルがある場合', () => {
    test('同じ相対パスのroot切替とproject解除で古い投影を解放する', () => {
      const root = createSnapshotFixture({ 'a.zsh': '# First root\nhelper() { : }\n' });
      const other = createSnapshotFixture({ 'a.zsh': '# Second root\nhelper() { : }\n' });
      const previous = refreshFunctionSnapshot({ projectRoot: root, documents: [] });
      const next = refreshFunctionSnapshot({
        projectRoot: other,
        previous,
        documents: [],
        changedPaths: [],
      });

      expect(next.targets.get('helper')?.[0].info.documentation?.description).toBe('Second root');
      expect(next.targets.get('helper')?.[0].location.uri).toBe(
        pathToFileURL(path.join(other, 'a.zsh')).href,
      );
      expect([...next.fileProjections.keys()]).not.toContain(
        [...previous.fileProjections.keys()][0],
      );
      const cleared = refreshFunctionSnapshot({ projectRoot: '', previous: next, documents: [] });

      expect(cleared.fileProjections.size).toBe(0);
      expect(cleared.targets.size).toBe(0);
      expect(previous.targets.get('helper')?.[0].info.documentation?.description).toBe(
        'First root',
      );
    });
  });
});
