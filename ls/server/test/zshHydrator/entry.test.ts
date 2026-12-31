import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, test } from 'vitest';
import { projectFiles } from '../support/projectFiles';
import { createShellDocument } from '../support/shellDocument';
import { scanFixture } from './scanFixture';

const disk = projectFiles('z-entry-');

function openEditedFile() {
  const root = disk.create({ 'file.zsh': 'disk() { : }\n' });
  const opened = createShellDocument({ root, file: 'file.zsh', content: 'live() { : }\n' });
  const previous = scanFixture({
    previous: scanFixture({ projectRoot: root, documents: [] }),
    projectRoot: root,
    documents: [opened],
    changedPaths: [],
  });

  function closeAfterChange() {
    const next = scanFixture({
      previous,
      projectRoot: root,
      documents: [opened],
      changedPaths: ['file.zsh'],
    });

    expect(next.index.files.get('file.zsh')).toBe(previous.index.files.get('file.zsh'));
    next.expectScanParity();
    const closed = scanFixture({
      previous: next,
      projectRoot: root,
      documents: [],
      changedPaths: [],
    });

    closed.expectScanParity();

    return closed.index.files.get('file.zsh')?.indexes.definitions[0]?.syntax.header.names[0]?.raw;
  }

  return { root, closeAfterChange };
}

describe('ZshHydrationEntry', () => {
  describe('未保存の文書とディスクが異なる場合', () => {
    test('ディスクが変更されても未保存文書を優先する', () => {
      const { root, closeAfterChange } = openEditedFile();

      disk.write(root, { 'file.zsh': 'saved() { : }\n' });

      expect(closeAfterChange()).toBe('saved');
    });
  });
});

describe('ZshHydrationEntry', () => {
  describe('開いたファイルが削除される場合', () => {
    test('ディスクから削除されても未保存文書を優先する', () => {
      const { root, closeAfterChange } = openEditedFile();

      fs.unlinkSync(path.join(root, 'file.zsh'));

      expect(closeAfterChange()).toBeUndefined();
    });
  });
});

describe('ZshHydrationEntry', () => {
  describe('ファイルがディレクトリに置き換わる場合', () => {
    test('ディスクがディレクトリへ置換されても未保存文書を優先する', () => {
      const { root, closeAfterChange } = openEditedFile();

      fs.unlinkSync(path.join(root, 'file.zsh'));

      fs.mkdirSync(path.join(root, 'file.zsh'));

      expect(closeAfterChange()).toBeUndefined();
    });
  });
});

describe('ZshHydrationEntry', () => {
  describe('ディスクにない文書を開く場合', () => {
    test('buffer-only文書の保存でdisk順序へ移し、未通知のdisk文書もopen時に対象だけ確認する', () => {
      const root = disk.create({ 'z.zsh': 'same() { : }\n' });
      const initial = scanFixture({ projectRoot: root, documents: [] });
      const opened = createShellDocument({ root, file: 'a.zsh', content: 'same() { : }\n' });
      const live = scanFixture({
        previous: initial,
        projectRoot: root,
        documents: [opened],
        changedPaths: [],
      });

      expect([...live.index.files.keys()]).toEqual(['z.zsh', 'a.zsh']);
      disk.write(root, { 'a.zsh': opened.getText() });
      const saved = scanFixture({
        previous: live,
        projectRoot: root,
        documents: [opened],
        changedPaths: ['a.zsh'],
      });

      expect([...saved.index.files.keys()]).toEqual(['a.zsh', 'z.zsh']);
      expect(saved.index.files.get('a.zsh')).toBe(live.index.files.get('a.zsh'));
      saved.expectScanParity();
      disk.write(root, { 'new.zsh': 'new_disk() { : }\n' });
      const additional = createShellDocument({
        root,
        file: 'new.zsh',
        content: 'new_live() { : }\n',
      });
      const next = scanFixture({
        previous: saved,
        projectRoot: root,
        documents: [opened, additional],
        changedPaths: [],
      });
      next.expectScanParity();
    });
  });
});
