import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, test, vi } from 'vitest';
import { projectFiles } from '../support/projectFiles';
import { scanFixture } from './scanFixture';
import { denyStat } from './statFixture';

const disk = projectFiles('z-scanProject-');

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
  const root = disk.create();
  const firstFile = path.join(root, 'a.zsh');
  const parent = path.join(root, parentDirectory);
  const changedFile = path.join(parent, 'b.zsh');

  fs.mkdirSync(parent, { recursive: true });
  fs.writeFileSync(firstFile, 'first() { : }\n');
  fs.writeFileSync(changedFile, 'removed() { : }\n');

  return { root, firstFile, parent, changedFile };
}

function expectOnlyFirst(result: Pick<ReturnType<typeof scanFixture>, 'index'>): void {
  expect([...result.index.files.keys()]).toEqual(['a.zsh']);
  expect([...result.index.diskPaths]).toEqual(['a.zsh']);
  expect(result.index.files.get('a.zsh')?.indexes.definitions[0]?.syntax.header.names[0]?.raw).toBe(
    'first',
  );
}

describe('scanProject', () => {
  describe('走査中にファイルを読めなくなる場合', () => {
    test('stat後にディレクトリへ置き換わったファイルも除外する', () => {
      const root = disk.create();
      const file = path.join(root, 'sample.zsh');
      fs.writeFileSync(file, 'helper() { : }\n');
      const replaceFile = beforeFirstRead(file, replaceWithDirectory.bind(null, file));

      const result = scanFixture({ projectRoot: root, documents: [] });

      expect(replaceFile).toHaveBeenCalledOnce();
      expect(result.index.files.size).toBe(0);
      expect(result.index.diskPaths.size).toBe(0);
    });

    test('読み取り権限などのI/Oエラーを呼び出し元へ返す', () => {
      const root = disk.create();
      const file = path.join(root, 'sample.zsh');
      fs.writeFileSync(file, 'helper() { : }\n');
      const denied = Object.assign(new Error('permission denied'), { code: 'EACCES' });
      denyStat(file, denied);

      expect(scanFixture.bind(null, { projectRoot: root, documents: [] })).toThrow(denied);
    });

    test('走査中に削除されたファイルを除外する', () => {
      const { root, firstFile, changedFile } = changingFileFixture();
      const removeFile = beforeFirstStat(firstFile, fs.unlinkSync.bind(fs, changedFile));

      const result = scanFixture({ projectRoot: root, documents: [] });

      expect(removeFile).toHaveBeenCalledOnce();
      expectOnlyFirst(result);
    });
  });
});

describe('scanProject', () => {
  describe('走査中に親ディレクトリが変化する場合', () => {
    test('走査中に親がファイルへ置換された項目を除外する', () => {
      const { root, firstFile, parent, changedFile } = changingFileFixture('directory');
      const removeFile = beforeFirstStat(
        firstFile,
        replaceWithFile.bind(null, parent, changedFile),
      );

      const result = scanFixture({ projectRoot: root, documents: [] });

      expect(removeFile).toHaveBeenCalledOnce();
      expectOnlyFirst(result);
    });

    test('走査中にディレクトリへ置換された項目を除外する', () => {
      const { root, firstFile, changedFile } = changingFileFixture();
      const removeFile = beforeFirstStat(firstFile, replaceWithDirectory.bind(null, changedFile));

      const result = scanFixture({ projectRoot: root, documents: [] });

      expect(removeFile).toHaveBeenCalledOnce();
      expectOnlyFirst(result);
    });
  });
});
