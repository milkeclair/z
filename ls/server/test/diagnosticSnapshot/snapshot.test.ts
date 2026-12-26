import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from 'vitest';
import { TextDocument } from 'vscode-languageserver-textdocument';
import { validateTextDocument } from '../../src/diagnosticSnapshot/document';
import { refreshDiagnosticSnapshot } from '../../src/diagnosticSnapshot/snapshot';
import { workspaceDiagnostics } from '../../src/diagnosticSnapshot/workspace';
import * as declarations from '../../src/diagnostics/declarations';
import * as facts from '../../src/diagnostics/facts';
import { refreshFunctionSnapshot } from '../../src/refreshFunctions/main';
import { analyzeFixture } from '../support/analyzeFixture';
import { createDiagnosticFixture } from '../support/diagnosticFixture';

const fixture = createDiagnosticFixture();

beforeAll(async () => {
  const environment = await fixture.initialize();

  expect(environment.kind).toBe('available');
});

afterAll(() => fixture.closeShell());

afterEach(() => {
  vi.restoreAllMocks();
  fixture.cleanupProjects();
});

const semantic = (items: ReturnType<typeof validateTextDocument>) =>
  items.filter((item) =>
    ['missing-positional-argument', 'missing-named-argument', 'undefined-command'].includes(
      item.code ?? '',
    ),
  );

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
  describe('制御コメントを診断へ適用する場合', () => {
    test('ignoreで呼び出し診断を除外する', () => {
      const project = fixture.prepare('greet # zls: ignore\n');

      const diagnostics = validateTextDocument(project);

      expect(semantic(diagnostics)).toEqual([]);
    });

    test('指定された診断コードをignoreで除外する', () => {
      const project = fixture.prepare('greet # zls: ignore missing-positional-argument\n');

      const diagnostics = validateTextDocument(project);

      expect(semantic(diagnostics)).toEqual([]);
    });

    test('文字列内のignoreを制御コメントとして扱わない', () => {
      const project = fixture.prepare('greet "# zls: ignore"\n');

      const diagnostics = validateTextDocument(project);

      expect(semantic(diagnostics)).toHaveLength(1);
    });

    test('ignoredをignoreとして扱わない', () => {
      const project = fixture.prepare('greet # zls: ignored\n');

      const diagnostics = validateTextDocument(project);

      expect(semantic(diagnostics)).toHaveLength(1);
    });

    test('example内のignoreを含む文書に余計な診断を出さない', () => {
      const project = fixture.prepare('# example:\n#   zls: ignore\ngreet() { : }\n', {
        definitions: '',
      });

      expect(project.diagnostics.files.get(project.textDocument.uri)?.items).toEqual([]);
    });
  });

  describe('変更に応じて診断キャッシュを更新する場合', () => {
    test('変更のない解析結果を再利用し、呼び出し編集では他ファイルを再走査しない', () => {
      const environment = fixture.environment();

      const project = fixture.prepare('greet one two\n');
      const spy = vi.spyOn(facts, 'collectFileFacts');
      const combine = vi.spyOn(declarations, 'combineDeclarations');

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
      const snapshot = refreshFunctionSnapshot({
        projectRoot: project.root,
        documents: [changed],
        previous: project.snapshot,
      });
      const next = refreshDiagnosticSnapshot({
        snapshot,
        environment,
        previous: project.diagnostics,
      });

      expect(spy).toHaveBeenCalledTimes(1);
      expect(combine).not.toHaveBeenCalled();
      expect(next.context).toBe(project.diagnostics.context);
      expect(next.files.get(project.definitionUri)).toBe(
        project.diagnostics.files.get(project.definitionUri),
      );
      const diagnostics2 = validateTextDocument({ diagnostics: next, textDocument: changed });

      expect(semantic(diagnostics2)).toHaveLength(1);
      const diagnostics3 = validateTextDocument({
        diagnostics: next,
        textDocument: project.textDocument,
      });

      expect(diagnostics3).toEqual([]);
    });

    test('module読み込みの追加・削除で未編集の呼び出しも再評価する', () => {
      const environment = fixture.environment();

      const project = fixture.prepare('zpty\n', { definitions: 'zmodload zsh/zpty\n' });

      const diagnostics2 = validateTextDocument(project);

      expect(semantic(diagnostics2)).toEqual([]);
      const changed = TextDocument.create(project.definitionUri, 'shellscript', 1, '');
      const snapshot = refreshFunctionSnapshot({
        projectRoot: project.root,
        documents: [project.textDocument, changed],
        previous: project.snapshot,
      });
      const next = refreshDiagnosticSnapshot({
        snapshot,
        environment,
        previous: project.diagnostics,
      });

      expect(next.files.get(project.textDocument.uri)?.source.facts).toBe(
        project.diagnostics.files.get(project.textDocument.uri)?.source.facts,
      );
      const diagnostics3 = validateTextDocument({
        diagnostics: next,
        textDocument: project.textDocument,
      });

      expect(semantic(diagnostics3)).toMatchObject([{ code: 'undefined-command' }]);
      const restored = TextDocument.create(
        project.definitionUri,
        'shellscript',
        2,
        'zmodload zsh/zpty\n',
      );
      const restoredSnapshot = refreshFunctionSnapshot({
        projectRoot: project.root,
        documents: [project.textDocument, restored],
        previous: snapshot,
      });
      const checked = refreshDiagnosticSnapshot({
        snapshot: restoredSnapshot,
        environment,
        previous: next,
      });

      const diagnostics4 = validateTextDocument({
        diagnostics: checked,
        textDocument: project.textDocument,
      });

      expect(semantic(diagnostics4)).toEqual([]);
    });

    test('calleeのドキュメント変更で未編集の呼び出しを再評価する', () => {
      const environment = fixture.environment();

      const project = fixture.prepare('greet one two\n');
      const changed = TextDocument.create(
        project.definitionUri,
        'shellscript',
        1,
        '# $3: third\ngreet() { print "$3" }\n',
      );
      const snapshot = refreshFunctionSnapshot({
        projectRoot: project.root,
        documents: [project.textDocument, changed],
        previous: project.snapshot,
      });
      const next = refreshDiagnosticSnapshot({
        snapshot,
        environment,
        previous: project.diagnostics,
      });

      expect(next.files.get(project.textDocument.uri)?.source.facts).toBe(
        project.diagnostics.files.get(project.textDocument.uri)?.source.facts,
      );
      const diagnostics2 = validateTextDocument({
        diagnostics: next,
        textDocument: project.textDocument,
      });

      expect(semantic(diagnostics2)).toHaveLength(1);
    });
  });

  describe('workspace外の文書に局所宣言を適用する場合', () => {
    test('workspace外のaliasはその文書へ適用し、projectへ混ぜない', () => {
      const project = fixture.prepare('fixture-outside-alias\n');
      const { outside, diagnostics } = openOutside({
        project,
        filename: 'outside.zsh',
        content: "alias fixture-outside-alias='print x'\nfixture-outside-alias\n",
        previous: project.diagnostics,
      });

      expect(semantic(validateTextDocument({ diagnostics, textDocument: outside }))).toEqual([]);
      expect(
        semantic(validateTextDocument({ diagnostics, textDocument: project.textDocument })),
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

      expect(semantic(validateTextDocument({ diagnostics, textDocument: outside }))).toEqual([]);
      expect(
        semantic(validateTextDocument({ diagnostics, textDocument: project.textDocument })),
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

      expect(semantic(validateTextDocument({ diagnostics, textDocument: outside }))).toMatchObject([
        { code: 'missing-positional-argument' },
      ]);
      expect(
        semantic(validateTextDocument({ diagnostics, textDocument: project.textDocument })),
      ).toMatchObject([{ code: 'undefined-command' }]);
    });
  });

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

  describe('構文の診断を返す場合', () => {
    test('未完成の引用をlexerの診断として返す', () => {
      const project = fixture.prepare('print "unfinished\n');

      const diagnostics = validateTextDocument(project);

      expect(diagnostics).toMatchObject([
        {
          source: 'z-ls/lexer',
          code: 'unclosedQuote',
          message: 'Unclosed double quote.',
          range: { start: { line: 0, character: 'print '.length }, end: { line: 1, character: 0 } },
        },
      ]);
    });

    test('未完成のifをparserの診断として返す', () => {
      const project = fixture.prepare('if true; then\n');

      const diagnostics = validateTextDocument(project);

      const lineEnd = 'if true; then'.length;

      expect(diagnostics).toMatchObject([
        {
          source: 'z-ls/parser',
          code: 'missingCompoundEnd',
          message: 'Expected fi',
          range: {
            start: { line: 0, character: lineEnd },
            end: { line: 0, character: lineEnd },
          },
        },
      ]);
    });
  });

  describe('書式の診断を返す場合', () => {
    test('CRLFの書式診断は改行を含まないLSP範囲を返す', () => {
      const project = fixture.prepare(' \r\nprint x\r\n');

      const diagnostics = validateTextDocument(project);

      expect(diagnostics).toMatchObject([
        {
          code: 'empty-line',
          range: { start: { line: 0, character: 0 }, end: { line: 0, character: 1 } },
        },
      ]);
    });

    test('literal内の空行に書式診断を適用しない', () => {
      const project = fixture.prepare('print "a\n  \nb"\n');

      const diagnostics = validateTextDocument(project);

      expect(diagnostics).toEqual([]);
    });

    test('末尾の改行がない場合は最終行の終端を報告する', () => {
      const project = fixture.prepare('print x\nprint y');

      const diagnostics = validateTextDocument(project);
      const lineEnd = 'print y'.length;

      expect(diagnostics).toMatchObject([
        {
          code: 'final-newline',
          range: {
            start: { line: 1, character: lineEnd },
            end: { line: 1, character: lineEnd },
          },
        },
      ]);
    });
  });
});
