import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';
import { analyzeFixture } from '../support/analyzeFixture';
import { contractFixture } from '../support/contractFixture';

const { fixture, original, refreshDefinition, messages } = contractFixture();

describe('refreshDiagnosticSnapshot', () => {
  describe('関数の解決順序が変わる場合', () => {
    test('同名定義の順序変更で解決先の引数仕様を再評価する', () => {
      const first = '# $1: first\ngreet() { print "$1" }\n';
      const second = '# $2: second\ngreet() { print "$2" }\n';
      const project = fixture.prepare('greet one\n', { definitions: first + second });

      expect(messages(project, project.textDocument.uri)).toEqual([]);
      const next = refreshDefinition({ project, text: second + first });

      expect(messages(next, project.textDocument.uri)).toContain(
        'Missing required argument(s): $2',
      );
      next.expectFresh();
    });

    test('定義ファイルの移動でグローバル候補が変わる場合を検出する', () => {
      const environment = fixture.environment();

      const project = fixture.prepare('greet one\n', {
        definitions: '# $1: first\ngreet() { print "$1" }\n',
      });
      fs.writeFileSync(
        path.join(project.root, 'later.zsh'),
        '# $2: second\ngreet() { print "$2" }\n',
      );
      const beforeMove = analyzeFixture({
        projectRoot: project.root,
        documents: [project.textDocument],
        environment,
        previous: project,
      });
      fs.renameSync(fileURLToPath(project.definitionUri), path.join(project.root, 'z-last.zsh'));
      const moved = analyzeFixture({
        projectRoot: project.root,
        documents: [project.textDocument],
        environment,
        previous: beforeMove,
      });

      expect(messages(moved, project.textDocument.uri)).toContain(
        'Missing required argument(s): $2',
      );
      moved.expectFresh();
    });
  });
});

describe('refreshDiagnosticSnapshot', () => {
  describe('定義の所属するファイルが変わる場合', () => {
    test('引数仕様が同じでも候補URIの変更では再診断する', () => {
      const environment = fixture.environment();

      const project = fixture.prepare('greet one\n', { definitions: original });
      fs.renameSync(fileURLToPath(project.definitionUri), path.join(project.root, 'moved.zsh'));
      const next = analyzeFixture({
        projectRoot: project.root,
        documents: [project.textDocument],
        environment,
        previous: project,
      });

      expect(next.snapshot.targets.get('greet')?.[0].location.uri).not.toBe(
        project.snapshot.targets.get('greet')?.[0].location.uri,
      );
      expect(next.diagnostics.files.get(project.textDocument.uri)).not.toBe(
        project.diagnostics.files.get(project.textDocument.uri),
      );
      expect(messages(next, project.textDocument.uri)).toEqual(
        messages(project, project.textDocument.uri),
      );
      next.expectFresh();
    });
  });
});
