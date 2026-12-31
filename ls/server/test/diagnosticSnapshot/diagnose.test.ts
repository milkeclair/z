import { describe, expect, test } from 'vitest';
import { TextDocument } from 'vscode-languageserver-textdocument';
import { analyzeFixture } from '../support/analyzeFixture';
import { createDiagnosticFixture } from '../support/diagnosticFixture';

const fixture = createDiagnosticFixture();

describe('refreshDiagnosticSnapshot', () => {
  describe('モジュールの読込条件を変える場合', () => {
    test('module読み込みの追加・削除で未編集の呼び出しも再評価する', () => {
      const environment = fixture.environment();

      const project = fixture.prepare('zpty\n', { definitions: 'zmodload zsh/zpty\n' });

      const diagnostics2 = fixture.report(project).calls;

      expect(diagnostics2).toEqual([]);
      const changed = TextDocument.create(project.definitionUri, 'shellscript', 1, '');
      const revision = analyzeFixture({
        projectRoot: project.root,
        documents: [project.textDocument, changed],
        environment,
        previous: project,
      });
      const next = revision.diagnostics;

      expect(next.files.get(project.textDocument.uri)?.source.facts).toBe(
        project.diagnostics.files.get(project.textDocument.uri)?.source.facts,
      );
      const diagnostics3 = fixture.report(project, next).calls;

      expect(diagnostics3).toMatchObject([{ code: 'undefined-command' }]);
      const restored = TextDocument.create(
        project.definitionUri,
        'shellscript',
        2,
        'zmodload zsh/zpty\n',
      );
      const { diagnostics: checked } = analyzeFixture({
        projectRoot: project.root,
        documents: [project.textDocument, restored],
        environment,
        previous: revision,
      });

      const diagnostics4 = fixture.report(project, checked).calls;

      expect(diagnostics4).toEqual([]);
    });
  });
});

describe('refreshDiagnosticSnapshot', () => {
  describe('呼び出し先の文書を変える場合', () => {
    test('calleeのドキュメント変更で未編集の呼び出しを再評価する', () => {
      const environment = fixture.environment();

      const project = fixture.prepare('greet one two\n');
      const changed = TextDocument.create(
        project.definitionUri,
        'shellscript',
        1,
        '# $3: third\ngreet() { print "$3" }\n',
      );
      const { diagnostics: next } = analyzeFixture({
        projectRoot: project.root,
        documents: [project.textDocument, changed],
        environment,
        previous: project,
      });

      expect(next.files.get(project.textDocument.uri)?.source.facts).toBe(
        project.diagnostics.files.get(project.textDocument.uri)?.source.facts,
      );
      const diagnostics2 = fixture.report(project, next).calls;

      expect(diagnostics2).toHaveLength(1);
    });
  });
});
