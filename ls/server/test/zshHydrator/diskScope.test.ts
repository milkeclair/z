import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, test, vi } from 'vitest';
import { projectFiles } from '../support/projectFiles';
import { createShellDocument } from '../support/shellDocument';
import { scanFixture } from './scanFixture';

const disk = projectFiles('z-diskScope-');

function requestedPaths(calls: readonly (readonly unknown[])[]): readonly unknown[] {
  return calls.map(([filename]) => filename);
}

describe('diskScope', () => {
  describe('パスの大文字小文字が異なる場合', () => {
    test('拡張子と除外ディレクトリの大文字小文字を全走査と差分照合で同じように扱う', () => {
      const root = disk.create();
      const previous = scanFixture({ projectRoot: root, documents: [] });

      const uppercaseExtension = 'ignored.ZSH';
      const uppercaseGit = path.join('.GIT', 'helper.zsh');
      const uppercaseDependencies = path.join('NODE_MODULES', 'helper.zsh');
      const changedPaths = [uppercaseExtension, uppercaseGit, uppercaseDependencies, 'shell.zsh'];

      for (const file of changedPaths) {
        disk.write(root, { [file]: 'helper() { : }\n' });
      }

      const next = scanFixture({
        previous,
        projectRoot: root,
        documents: [],
        changedPaths,
      });

      expect([...next.index.files.keys()]).toEqual([
        uppercaseGit,
        uppercaseDependencies,
        'shell.zsh',
      ]);
      next.expectScanParity();
    });
  });
});

describe('diskScope', () => {
  describe('走査対象外のパスを通知する場合', () => {
    test('hiddenパスを含め、git・依存・project外・対象外拡張子のdisk通知を除外する', () => {
      const root = disk.create();
      const previous = scanFixture({ projectRoot: root, documents: [] });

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
        disk.write(root, { [file]: 'helper() { : }\n' });
      }

      const outside = path.join(path.dirname(root), `${path.basename(root)}-outside.zsh`);
      const stat = vi.spyOn(fs, 'statSync');
      const next = scanFixture({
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
      expect([...next.index.files.keys()]).toEqual([
        '.config/helper.zsh',
        '.git-copy/helper.zsh',
        '.hidden.zsh',
        'node_modules-copy/helper.zsh',
      ]);
      next.expectScanParity();
    });
  });
});

describe('diskScope', () => {
  describe('走査対象外の文書を開く場合', () => {
    test('diskの除外対象でも開いている文書は解析し、閉じたら除外する', () => {
      const root = disk.create();
      const file = 'node_modules/helper.zsh';
      disk.write(root, { [file]: 'disk() { : }\n' });
      const previous = scanFixture({ projectRoot: root, documents: [] });
      const opened = createShellDocument({ root, file, version: 1, content: 'live() { : }\n' });
      const next = scanFixture({
        previous,
        projectRoot: root,
        documents: [opened],
        changedPaths: [file],
      });

      expect(next.index.files.get(file)?.indexes.definitions[0]?.syntax.header.names[0]?.raw).toBe(
        'live',
      );
      expect(next.index.diskPaths.has(file)).toBe(false);
      next.expectScanParity();

      const closed = scanFixture({
        previous: next,
        projectRoot: root,
        documents: [],
        changedPaths: [],
      });

      expect(closed.index.files.has(file)).toBe(false);
      closed.expectScanParity();
    });
  });
});

describe('diskScope', () => {
  describe('隠しパスを走査する場合', () => {
    test('隠しファイルと隠しディレクトリ内のdisk文書も読み込む', () => {
      const root = disk.create();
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
        [...scanFixture({ projectRoot: root, documents: [] }).index.files.keys()].toSorted(),
      ).toEqual(['.config/sample.zsh', '.hidden.zsh']);
    });
  });
});
