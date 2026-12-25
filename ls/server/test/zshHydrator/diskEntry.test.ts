import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { hydrateDiskFile, statRegularFile } from '../../src/zshHydrator/diskEntry';
import { createTemporaryDirectories } from '../support/tempDirectories';

const temporaryDirectories = createTemporaryDirectories();

function failRead(filename: string, error: Error): void {
  const original = fs.readFileSync;
  vi.spyOn(fs, 'readFileSync').mockImplementation((...args) => {
    if (args[0] === filename) {
      throw error;
    }

    return original(...args);
  });
}

function failingOptions(error: Error) {
  return {
    get directiveNamespaces(): never {
      throw error;
    },
  };
}

function diskInput(content: string) {
  const projectRoot = temporaryDirectories.create('z-disk-entry-');
  const relativePath = 'sample.zsh';
  const filename = path.join(projectRoot, relativePath);
  fs.writeFileSync(filename, content);

  return { filename, request: { cached: undefined, projectRoot, relativePath, options: {} } };
}

afterEach(() => {
  vi.restoreAllMocks();
  temporaryDirectories.cleanup();
});

describe('statRegularFile', () => {
  describe('ファイル以外のパスを確認する場合', () => {
    test('ディレクトリと消失したファイルは対象外を返す', () => {
      const projectRoot = temporaryDirectories.create('z-disk-stat-');

      expect(statRegularFile(projectRoot)).toBeNull();
      expect(statRegularFile(path.join(projectRoot, 'missing.zsh'))).toBeNull();
    });
  });
});

describe('hydrateDiskFile', () => {
  describe('以前の解析があるファイルを読み込む場合', () => {
    test('更新されていなければ実際の読み込みをせず同じ解析を返す', () => {
      const projectRoot = temporaryDirectories.create('z-disk-entry-');
      const relativePath = 'sample.zsh';
      fs.writeFileSync(path.join(projectRoot, relativePath), 'helper() { : }');
      const previous = hydrateDiskFile({
        cached: undefined,
        projectRoot,
        relativePath,
        options: {},
      });
      const read = vi.spyOn(fs, 'readFileSync');

      const next = hydrateDiskFile({
        cached: previous ?? undefined,
        projectRoot,
        relativePath,
        options: {},
      });

      expect(previous).not.toBeNull();
      expect(next).toBe(previous);
      expect(read).not.toHaveBeenCalled();
    });
  });

  describe('ディスク上の新しいファイルを読み込む場合', () => {
    test('statの後でファイルが消失した場合だけ対象外にする', () => {
      const { filename, request } = diskInput('helper() { : }');
      const error = Object.assign(new Error('file disappeared'), { code: 'ENOENT' });
      failRead(filename, error);

      expect(hydrateDiskFile(request)).toBeNull();
    });

    test('読み込み時に権限エラーが起きた場合は通知する', () => {
      const { filename, request } = diskInput('helper() { : }');
      const error = Object.assign(new Error('permission denied'), { code: 'EACCES' });
      failRead(filename, error);

      expect(hydrateDiskFile.bind(null, request)).toThrow(error);
    });

    test('内容が空のファイルも有効な解析結果を返す', () => {
      const { request } = diskInput('');

      expect(hydrateDiskFile(request)).toMatchObject({
        fingerprint: { kind: 'disk', size: 0 },
        analysis: { ast: { syntax: { eof: { kind: 'eof' } } } },
      });
    });

    test('解析処理から同じエラーコードが返されてもディスク消失とみなさない', () => {
      const { request } = diskInput('# zls: ignore\nhelper() { : }');
      const error = Object.assign(new Error('analysis failure'), { code: 'ENOENT' });
      const failing = { ...request, options: failingOptions(error) };

      expect(hydrateDiskFile.bind(null, failing)).toThrow(error);
    });
  });
});
