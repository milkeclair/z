import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, test } from 'vitest';
import { directivesOf } from '../../src/zshHydrator/directivesOf';
import { documentationOf } from '../../src/zshHydrator/documentationOf';
import { projectFiles } from '../support/projectFiles';
import { createShellDocument } from '../support/shellDocument';
import { scanFixture } from './scanFixture';

const disk = projectFiles('z-inputs-');

/** ディスク上の引数契約を、未保存バッファの引数と制御コメントで上書きした状態。 */
function openUnsavedFixture() {
  const root = disk.create();
  fs.writeFileSync(path.join(root, 'sample.zsh'), '# $1: disk\nhelper() { : }\n');
  const first = scanFixture({ projectRoot: root, documents: [] });
  const opened = createShellDocument({
    root,
    file: 'sample.zsh',
    content: '# $name?: unsaved\nhelper() { : } # zls: ignore\n',
  });
  const live = scanFixture({ previous: first, projectRoot: root, documents: [opened] });
  const entry = live.index.files.get('sample.zsh');

  expect(entry).toBeDefined();

  if (!entry) {
    throw new Error('entry required');
  }

  return { root, opened, live, entry };
}

describe('projectDocumentInputs', () => {
  describe('同じ版の文書を受け取る場合', () => {
    test('同じversionと長さで開き直した文書も内容が変われば再解析する', () => {
      const root = disk.create();
      const first = scanFixture({
        previous: scanFixture({ projectRoot: root, documents: [] }),
        projectRoot: root,
        documents: [
          createShellDocument({ root, file: 'sample.zsh', version: 1, content: 'first() { : }\n' }),
        ],
      });
      const next = scanFixture({
        previous: first,
        projectRoot: root,
        documents: [
          createShellDocument({ root, file: 'sample.zsh', version: 1, content: 'other() { : }\n' }),
        ],
      });

      expect(
        next.index.files.get('sample.zsh')?.indexes.definitions[0]?.syntax.header.names[0]?.raw,
      ).toBe('other');
      expect(next.index.files.get('sample.zsh')).not.toBe(first.index.files.get('sample.zsh'));
      expect(
        first.index.files.get('sample.zsh')?.indexes.definitions[0]?.syntax.header.names[0]?.raw,
      ).toBe('first');
      const unchanged = scanFixture({
        previous: next,
        projectRoot: root,
        documents: [
          createShellDocument({ root, file: 'sample.zsh', version: 1, content: 'other() { : }\n' }),
        ],
      });

      expect(unchanged.index.files.get('sample.zsh')).toBe(next.index.files.get('sample.zsh'));
    });
  });
});

describe('projectDocumentInputs', () => {
  describe('未保存のテキストを優先する場合', () => {
    test('未保存テキストを優先し、版変更で古い付加情報を置き換える', () => {
      const { root, opened, live, entry } = openUnsavedFixture();

      expect(documentationOf(entry.indexes.definitions[0])?.parameters).toMatchObject([
        { parameter: { kind: 'named', name: 'name', optional: true } },
      ]);
      expect(entry.analysis.ast.comments.flatMap(directivesOf)).toHaveLength(1);
      expect(
        scanFixture({ previous: live, projectRoot: root, documents: [opened] }).index.files.get(
          'sample.zsh',
        ),
      ).toBe(entry);
      const edited = createShellDocument({
        root,
        file: 'sample.zsh',
        version: 2,
        content: 'helper() { : }\n',
      });
      const refreshed = scanFixture({
        previous: live,
        projectRoot: root,
        documents: [edited],
      });
      const next = refreshed.index.files.get('sample.zsh');

      if (!next) {
        throw new Error('entry required');
      }

      expect(next.analysis.ast).not.toBe(entry.analysis.ast);
      expect(documentationOf(next.indexes.definitions[0])).toBeNull();
      expect(next.analysis.ast.comments).toEqual([]);
      expect(entry.analysis.ast.comments.flatMap(directivesOf)).toHaveLength(1);
      const closed = scanFixture({ previous: refreshed, projectRoot: root, documents: [] });

      const disk = closed.index.files.get('sample.zsh');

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

describe('projectDocumentInputs', () => {
  describe('新しい文書を開く場合', () => {
    test('新規bufferとdot名を扱い、project外の文書を除外する', () => {
      const root = disk.create();
      const initialProject = scanFixture({ projectRoot: root, documents: [] });
      const result = scanFixture({
        previous: initialProject,
        projectRoot: root,
        documents: [
          createShellDocument({ root, file: '..helper.zsh', content: 'helper() { : }\n' }),
          createShellDocument({ root, file: 'new.zsh', content: 'new_function() { : }\n' }),
          createShellDocument({
            root: path.dirname(root),
            file: 'outside.zsh',
            version: 1,
            content: 'outside() { : }\n',
          }),
        ],
      });

      expect([...result.index.files.keys()].toSorted()).toEqual(['..helper.zsh', 'new.zsh']);
      expect(result.index.diskPaths.size).toBe(0);
      expect(initialProject.index.files.size).toBe(0);
    });
  });
});
