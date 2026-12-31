import { describe, expect, test } from 'vitest';
import { createDiagnosticFixture } from '../support/diagnosticFixture';

const fixture = createDiagnosticFixture();

describe('validateTextDocument', () => {
  describe('制御コメントを診断へ適用する場合', () => {
    test('ignoreで呼び出し診断を除外する', () => {
      const project = fixture.prepare('greet # zls: ignore\n');

      const report = fixture.report(project);

      expect(report.calls).toEqual([]);
    });

    test('指定された診断コードをignoreで除外する', () => {
      const project = fixture.prepare('greet # zls: ignore missing-positional-argument\n');

      const report = fixture.report(project);

      expect(report.calls).toEqual([]);
    });

    test('文字列内のignoreを制御コメントとして扱わない', () => {
      const project = fixture.prepare('greet "# zls: ignore"\n');

      const report = fixture.report(project);

      expect(report.calls).toHaveLength(1);
    });

    test('ignoredをignoreとして扱わない', () => {
      const project = fixture.prepare('greet # zls: ignored\n');

      const report = fixture.report(project);

      expect(report.calls).toHaveLength(1);
    });

    test('example内のignoreを含む文書に余計な診断を出さない', () => {
      const project = fixture.prepare('# example:\n#   zls: ignore\ngreet() { : }\n', {
        definitions: '',
      });

      expect(project.diagnostics.files.get(project.textDocument.uri)?.items).toEqual([]);
    });
  });
});

describe('validateTextDocument', () => {
  describe('構文の診断を返す場合', () => {
    test('未完成の引用をlexerの診断として返す', () => {
      const project = fixture.prepare('print "unfinished\n');

      const diagnostics = fixture.report(project).items;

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

      const diagnostics = fixture.report(project).items;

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
});

describe('validateTextDocument', () => {
  describe('書式の診断を返す場合', () => {
    test('CRLFの書式診断は改行を含まないLSP範囲を返す', () => {
      const project = fixture.prepare(' \r\nprint x\r\n');

      const diagnostics = fixture.report(project).items;

      expect(diagnostics).toMatchObject([
        {
          code: 'empty-line',
          range: { start: { line: 0, character: 0 }, end: { line: 0, character: 1 } },
        },
      ]);
    });

    test('literal内の空行に書式診断を適用しない', () => {
      const project = fixture.prepare('print "a\n  \nb"\n');

      const diagnostics = fixture.report(project).items;

      expect(diagnostics).toEqual([]);
    });

    test('末尾の改行がない場合は最終行の終端を報告する', () => {
      const project = fixture.prepare('print x\nprint y');

      const diagnostics = fixture.report(project).items;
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
