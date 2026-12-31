import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, test } from 'vitest';
import { refreshFunctionSnapshot } from '../../src/refreshFunctions/main';
import { projectFiles } from '../support/projectFiles';
import { createShellDocument } from '../support/shellDocument';

const disk = projectFiles('z-file-projection-');

describe('projectFunctions', () => {
  describe('保存した文書を閉じる場合', () => {
    test('保存とcloseで最新のdiskへ戻し、無関係なファイルの投影を共有する', () => {
      const root = disk.create({
        'a.zsh': '# Disk\nhelper() { : }\n',
        'b.zsh': 'stable() { : }\n',
      });
      const opened = createShellDocument({
        root,
        file: 'a.zsh',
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
  describe('ファイル名や構成を変更する場合', () => {
    test('rename・削除・関数の消失で不要な投影を外し、候補を全走査と一致させる', () => {
      const root = disk.create({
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
      const root = disk.create({ 'a.zsh': 'helper() { : }\n' });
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
      const root = disk.create({ 'a.zsh': '# First root\nhelper() { : }\n' });
      const other = disk.create({ 'a.zsh': '# Second root\nhelper() { : }\n' });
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
