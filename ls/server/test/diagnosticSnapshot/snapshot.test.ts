import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, test, vi } from 'vitest';
import { TextDocument } from 'vscode-languageserver-textdocument';
import { validateTextDocument } from '../../src/diagnosticSnapshot/document';
import { refreshDiagnosticSnapshot } from '../../src/diagnosticSnapshot/snapshot';
import { workspaceDiagnostics } from '../../src/diagnosticSnapshot/workspace';
import * as declarations from '../../src/diagnostics/declarations';
import * as facts from '../../src/diagnostics/facts';
import { analyzeFixture } from '../support/analyzeFixture';
import { callDiagnostics } from '../support/callDiagnostics';
import { createDiagnosticFixture } from '../support/diagnosticFixture';

const fixture = createDiagnosticFixture();

// workspace外の文書を開いたときも、project内の文書は既存snapshotから引き継ぐ。
function openOutside({
  project,
  filename,
  content,
  previous,
}: {
  readonly project: ReturnType<typeof fixture.prepare>;
  readonly filename: string;
  readonly content: string;
  readonly previous?: ReturnType<typeof refreshDiagnosticSnapshot>;
}) {
  const outside = TextDocument.create(
    pathToFileURL(path.join(path.dirname(project.root), filename)).href,
    'shellscript',
    1,
    content,
  );
  const { diagnostics } = analyzeFixture({
    projectRoot: project.root,
    documents: [project.textDocument, outside],
    environment: fixture.environment(),
    previous: { snapshot: project.snapshot, diagnostics: previous },
  });

  return { outside, diagnostics };
}

describe('refreshDiagnosticSnapshot', () => {
  describe('解析結果に変化がない場合', () => {
    test('変更のない解析結果を再利用し、呼び出し編集では他ファイルを再走査しない', () => {
      const environment = fixture.environment();

      const project = fixture.prepare('greet one two\n');
      const spy = vi.spyOn(facts, 'collectFileFacts');
      const combine = vi.spyOn(declarations, 'collectDeclarations');

      expect(
        refreshDiagnosticSnapshot({
          snapshot: project.snapshot,
          environment,
          previous: project.diagnostics,
        }),
      ).toBe(project.diagnostics);
      const changed = TextDocument.create(
        project.textDocument.uri,
        'shellscript',
        2,
        'greet one\n',
      );
      const { diagnostics: next } = analyzeFixture({
        projectRoot: project.root,
        documents: [changed],
        environment,
        previous: project,
      });

      expect(spy).toHaveBeenCalledTimes(1);
      expect(combine).not.toHaveBeenCalledWith(
        expect.objectContaining({ sources: expect.anything() }),
      );
      expect(next.context).toBe(project.diagnostics.context);
      expect(next.files.get(project.definitionUri)).toBe(
        project.diagnostics.files.get(project.definitionUri),
      );
      const diagnostics2 = validateTextDocument({ diagnostics: next, textDocument: changed });

      expect(callDiagnostics(diagnostics2)).toHaveLength(1);
      const diagnostics3 = validateTextDocument({
        diagnostics: next,
        textDocument: project.textDocument,
      });

      expect(diagnostics3).toEqual([]);
    });
  });
});

describe('refreshDiagnosticSnapshot', () => {
  describe('workspace外の文書に局所宣言を適用する場合', () => {
    test('workspace外のaliasはその文書へ適用し、projectへ混ぜない', () => {
      const project = fixture.prepare('fixture-outside-alias\n');
      const { outside, diagnostics } = openOutside({
        project,
        filename: 'outside.zsh',
        content: "alias fixture-outside-alias='print x'\nfixture-outside-alias\n",
        previous: project.diagnostics,
      });

      expect(callDiagnostics(validateTextDocument({ diagnostics, textDocument: outside }))).toEqual(
        [],
      );
      expect(
        callDiagnostics(validateTextDocument({ diagnostics, textDocument: project.textDocument })),
      ).toHaveLength(1);
      expect(workspaceDiagnostics({ diagnostics }).items).not.toContainEqual(
        expect.objectContaining({ uri: outside.uri }),
      );
    });

    test('workspace外のmodule読み込みはその文書だけへ適用する', () => {
      const project = fixture.prepare('zpty\n', { definitions: '' });
      const { outside, diagnostics } = openOutside({
        project,
        filename: 'module-outside.zsh',
        content: 'zmodload zsh/zpty\nzpty\n',
      });

      expect(callDiagnostics(validateTextDocument({ diagnostics, textDocument: outside }))).toEqual(
        [],
      );
      expect(
        callDiagnostics(validateTextDocument({ diagnostics, textDocument: project.textDocument })),
      ).toMatchObject([{ code: 'undefined-command' }]);
    });

    test('workspace外の関数はその文書の診断に使い、projectへ混ぜない', () => {
      const project = fixture.prepare('fixture-outside-function\n');
      const { outside, diagnostics } = openOutside({
        project,
        filename: 'outside.zsh',
        content:
          '# $1: value\nfixture-outside-function() { print "$1" }\nfixture-outside-function\n',
      });

      expect(
        callDiagnostics(validateTextDocument({ diagnostics, textDocument: outside })),
      ).toMatchObject([{ code: 'missing-positional-argument' }]);
      expect(
        callDiagnostics(validateTextDocument({ diagnostics, textDocument: project.textDocument })),
      ).toMatchObject([{ code: 'undefined-command' }]);
    });
  });
});

describe('refreshDiagnosticSnapshot', () => {
  describe('workspaceの診断結果を返す場合', () => {
    test('workspaceレポートはopen versionと未保存ファイルを含み、削除済みの結果を空にする', () => {
      const project = fixture.prepare('greet one\n');
      const report = workspaceDiagnostics({
        diagnostics: project.diagnostics,
        previousResultIds: [
          { uri: 'file:///removed.zsh', value: 'old' },
          { uri: 'file:///removed.zsh', value: 'older' },
          { uri: project.textDocument.uri, value: 'old' },
        ],
      });

      const expectedReports = [
        {
          uri: project.textDocument.uri,
          version: 1,
          resultId: expect.any(String),
          kind: 'full',
          items: [expect.objectContaining({ code: 'missing-positional-argument' })],
        },
        {
          uri: project.definitionUri,
          version: null,
          resultId: expect.any(String),
          kind: 'full',
          items: [],
        },
        { uri: 'file:///removed.zsh', version: null, kind: 'full', items: [] },
      ];

      expect(report.items).toHaveLength(expectedReports.length);
      expect(report.items).toEqual(expect.arrayContaining(expectedReports));
    });
  });
});
