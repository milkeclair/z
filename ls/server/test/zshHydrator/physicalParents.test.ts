import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, test } from 'vitest';
import { projectFiles } from '../support/projectFiles';
import { createShellDocument } from '../support/shellDocument';
import { scanFixture } from './scanFixture';

const disk = projectFiles('z-physicalParents-');

describe('physicalParents', () => {
  describe('ルート自体がリンクである場合', () => {
    test('明示したprojectルートのリンクはたどり、文書のパスには指定時の名前を使う', () => {
      const fixture = disk.create();
      const physical = path.join(fixture, 'physical');
      const projectRoot = path.join(fixture, 'project');
      const file = path.join('nested', 'helper.zsh');
      disk.write(physical, { [file]: 'helper() { : }\n' });
      fs.symlinkSync(physical, projectRoot, 'junction');
      fs.symlinkSync(path.join(physical, 'nested'), path.join(physical, 'linked'), 'junction');

      const previous = scanFixture({ projectRoot, documents: [] });

      expect(previous.index.projectRoot).toBe(projectRoot);
      expect([...previous.index.files.keys()]).toEqual([file]);
      expect(previous.index.files.get(file)?.sourceFile).toBe(path.join(projectRoot, file));
      expect([...previous.index.diskPaths]).toEqual([file]);

      const next = scanFixture({
        previous,
        projectRoot,
        documents: [],
        changedPaths: [file],
      });

      expect(next.index).toBe(previous.index);
      next.expectScanParity();
    });
  });
});

describe('physicalParents', () => {
  describe('配下にリンクがある場合', () => {
    test('リンク先のディレクトリは差分通知からも重複して索引化しない', () => {
      const root = disk.create();
      const file = path.join('physical', 'helper.zsh');
      const alias = path.join('linked', 'helper.zsh');
      disk.write(root, { [file]: 'helper() { : }\n' });
      fs.symlinkSync(path.join(root, 'physical'), path.join(root, 'linked'), 'junction');
      const previous = scanFixture({ projectRoot: root, documents: [] });

      const next = scanFixture({
        previous,
        projectRoot: root,
        documents: [],
        changedPaths: [alias],
      });

      expect([...next.index.files.keys()]).toEqual([file]);
      expect([...next.index.diskPaths]).toEqual([file]);
      expect(next.index).toBe(previous.index);
      next.expectScanParity();
    });
  });
});

describe('physicalParents', () => {
  describe('リンク先の文書を開く場合', () => {
    test('リンク先でも開いている文書は解析し、閉じた時はディスク索引に残さない', () => {
      const root = disk.create();
      const file = path.join('physical', 'helper.zsh');
      const alias = path.join('linked', 'helper.zsh');
      disk.write(root, { [file]: 'helper() { : }\n' });
      fs.symlinkSync(path.join(root, 'physical'), path.join(root, 'linked'), 'junction');

      const document = createShellDocument({ root, file: alias, content: 'edited() { : }\n' });
      const previous = scanFixture({ projectRoot: root, documents: [] });

      const opened = scanFixture({
        previous,
        projectRoot: root,
        documents: [document],
        changedPaths: [alias],
      });

      expect(opened.index.files.get(alias)?.fingerprint.kind).toBe('document');
      expect(opened.index.diskPaths.has(alias)).toBe(false);
      opened.expectScanParity();

      const closed = scanFixture({
        previous: opened,
        projectRoot: root,
        documents: [],
        changedPaths: [],
      });

      expect([...closed.index.files.keys()]).toEqual([file]);
      expect([...closed.index.diskPaths]).toEqual([file]);
      closed.expectScanParity();
    });
  });
});
