import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, test, vi } from 'vitest';
import type { TextDocument } from 'vscode-languageserver-textdocument';
import { refreshZshHydrator, type ZshHydrator } from '../../src/zshHydrator/hydrator';
import { projectFiles } from '../support/projectFiles';
import { createShellDocument } from '../support/shellDocument';

import { denyStat } from './statFixture';

const disk = projectFiles('z-hydrator-diff-');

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

function requestedPaths(calls: readonly (readonly unknown[])[]): readonly unknown[] {
  return calls.map(([filename]) => filename);
}

describe('refreshZshHydrator', () => {
  describe('文書の編集だけを反映する場合', () => {
    test('buffer編集だけならdiskを走査せず、他ファイルのASTを共有する', () => {
      const root = disk.create({ 'a.zsh': 'first() { : }\n', 'b.zsh': 'second() { : }\n' });
      const previous = refreshZshHydrator({ projectRoot: root, documents: [] });
      const opened = createShellDocument({ root, file: 'a.zsh', content: 'edited() { : }\n' });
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
      const root = disk.create({ 'a.zsh': 'first() { : }\n', 'b.zsh': 'second() { : }\n' });
      const previous = refreshZshHydrator({ projectRoot: root, documents: [] });
      disk.write(root, { 'a.zsh': 'changed() { : }\n' });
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
      const root = disk.create({ 'z.zsh': 'last() { : }\n', 'old.zsh': 'old() { : }\n' });
      const previous = refreshZshHydrator({ projectRoot: root, documents: [] });
      fs.renameSync(path.join(root, 'old.zsh'), path.join(root, 'a.zsh'));
      disk.write(root, { 'b.zsh': 'added() { : }\n' });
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
  describe('ルートや解釈設定が変わる場合', () => {
    test('rootまたは解釈設定が変われば空の差分指定でも全体を作り直す', () => {
      const first = disk.create({ 'first.zsh': 'first() { : }\n' });
      const second = disk.create({ 'second.zsh': 'second() { : } # custom: ignore\n' });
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
      const root = disk.create({ 'file.zsh': 'helper() { : }\n' });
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
