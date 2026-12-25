import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { hydrateDiskFile, statRegularFile } from '../../src/zshHydrator/diskEntry';
import { createTemporaryDirectories } from '../support/tempDirectories';

const temporaryDirectories = createTemporaryDirectories();

afterEach(() => {
  vi.restoreAllMocks();
  temporaryDirectories.cleanup();
});

describe('statRegularFile', () => {
  describe('ファイル以外のパスを確認する場合', () => {
    test('ディレクトリと消失したファイルは対象外を返す', () => {
      const projectRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'z-disk-stat-'));
      temporaryDirectories.track(projectRoot);

      expect(statRegularFile(projectRoot)).toBeNull();
      expect(statRegularFile(path.join(projectRoot, 'missing.zsh'))).toBeNull();
    });
  });
});

describe('hydrateDiskFile', () => {
  describe('以前の解析があるファイルを読み込む場合', () => {
    test('更新されていなければ実際の読み込みをせず同じ解析を返す', () => {
      const projectRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'z-disk-entry-'));
      temporaryDirectories.track(projectRoot);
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
});
