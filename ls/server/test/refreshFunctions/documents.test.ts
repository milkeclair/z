import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, describe, expect, test } from 'vitest';
import { TextDocument } from 'vscode-languageserver-textdocument';
import { documentSnapshots } from '../../src/refreshFunctions/documents';
import { directivesOf } from '../../src/zshHydrator/directivesOf';
import { refreshZshHydrator } from '../../src/zshHydrator/hydrator';
import { createTemporaryDirectories } from '../support/tempDirectories';

const temporaryDirectories = createTemporaryDirectories();

afterEach(() => temporaryDirectories.cleanup());

describe('documentSnapshots', () => {
  describe('開いている文書の解析を再利用する場合', () => {
    test('現在版の解析が存在しない文書で古いディスクの解析を使わない', () => {
      const projectRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'z-document-revision-'));
      temporaryDirectories.track(projectRoot);
      const file = path.join(projectRoot, 'sample.zsh');
      fs.writeFileSync(file, 'disk() { : }');
      const document = TextDocument.create(
        pathToFileURL(file).href,
        'shellscript',
        1,
        'buffer() { : }',
      );
      const hydrator = refreshZshHydrator({
        projectRoot,
        documents: [],
      });

      const snapshots = documentSnapshots({
        documents: [document],
        project: hydrator,
        previous: new Map(),
      });
      const snapshot = snapshots.get(document.uri);

      expect(snapshot?.kind).toBe('local');
      expect(snapshot?.file).not.toBe(hydrator.files.get('sample.zsh'));
      expect(snapshot?.file.indexes.definitions[0].syntax.header.names[0].raw).toBe('buffer');
    });
  });
});

describe('documentSnapshots', () => {
  describe('指示コメントの名前空間を変更する場合', () => {
    test('プロジェクト外文書の解釈設定が変わった場合は再解析する', () => {
      const root = fs.mkdtempSync(path.join(os.tmpdir(), 'z-document-options-'));
      temporaryDirectories.track(root);
      const projectRoot = path.join(root, 'project');
      fs.mkdirSync(projectRoot);
      const document = TextDocument.create(
        pathToFileURL(path.join(root, 'outside.zsh')).href,
        'shellscript',
        1,
        '# custom: ignore\nprint done',
      );
      const hydrator = refreshZshHydrator({
        projectRoot,
        documents: [],
      });
      const previous = documentSnapshots({
        documents: [document],
        project: hydrator,
        previous: new Map(),
      });
      const configured = refreshZshHydrator({
        previous: hydrator,
        projectRoot,
        documents: [],
        options: { directiveNamespaces: ['custom'] },
      });

      const next = documentSnapshots({ documents: [document], project: configured, previous });

      expect(next.get(document.uri)).not.toBe(previous.get(document.uri));
      expect(previous.get(document.uri)?.file.analysis.ast.comments.flatMap(directivesOf)).toEqual(
        [],
      );
      expect(next.get(document.uri)?.file.analysis.ast.comments.flatMap(directivesOf)).toHaveLength(
        1,
      );
    });
  });

  describe('ローカルファイルではない文書を開いた場合', () => {
    test('zsh拡張子でもローカルファイルの解析対象にしない', () => {
      const document = TextDocument.create('untitled:sample.zsh', 'shellscript', 1, 'f() { :; }');
      const snapshots = documentSnapshots({
        documents: [document],
        project: refreshZshHydrator({ projectRoot: '', documents: [] }),
        previous: new Map(),
      });

      expect(snapshots.has(document.uri)).toBe(false);
    });
  });
});
