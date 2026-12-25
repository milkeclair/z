import { describe, expect, test } from 'vitest';
import { DiagnosticSeverity } from 'vscode-languageserver/node';
import { syntaxDiagnostics } from '../../src/diagnostics/syntax';
import type { AnalysisDiagnostics } from '../../src/zshHydrator/fileHydration';

function isQuoteIgnored(line: number, code?: string): boolean {
  return line === 0 && code === 'unclosedQuote';
}

describe('syntaxDiagnostics', () => {
  describe('解析段階の異なる診断を表示する場合', () => {
    test('解析段階に応じたsourceと深刻度を返す', () => {
      const range = {
        start: { offset: 1, line: 0, character: 1 },
        end: { offset: 2, line: 0, character: 2 },
      };
      const diagnostics: AnalysisDiagnostics = {
        lexer: [{ kind: 'unclosedQuote', message: 'quote', sourceFile: 'x.zsh', range }],
        parser: [{ kind: 'missingClosingBrace', message: 'brace', sourceFile: 'x.zsh', range }],
        documentation: [{ kind: 'invalidParameterDoc', message: 'doc', range }],
      };

      expect(syntaxDiagnostics(diagnostics)).toMatchObject([
        {
          source: 'z-ls/lexer',
          code: 'unclosedQuote',
          severity: DiagnosticSeverity.Error,
          message: 'quote',
        },
        {
          source: 'z-ls/parser',
          code: 'missingClosingBrace',
          severity: DiagnosticSeverity.Error,
          message: 'brace',
        },
        {
          source: 'z-ls/documentation',
          code: 'invalidParameterDoc',
          severity: DiagnosticSeverity.Warning,
          message: 'doc',
        },
      ]);
    });

    test('埋め込みコードの元の行で抑制を判定し、表示位置を変換する', () => {
      const range = {
        start: { offset: 1, line: 0, character: 1 },
        end: { offset: 2, line: 0, character: 2 },
      };
      const diagnostics: AnalysisDiagnostics = {
        lexer: [{ kind: 'unclosedQuote', message: 'quote', sourceFile: 'x.zsh', range }],
        parser: [{ kind: 'missingClosingBrace', message: 'brace', sourceFile: 'x.zsh', range }],
        documentation: [],
      };

      const embeddingLine = 3;
      const result = syntaxDiagnostics(diagnostics, {
        controls: { matches: isQuoteIgnored },
        mapRange: (value) => ({
          start: { ...value.start, line: value.start.line + embeddingLine },
          end: { ...value.end, line: value.end.line + embeddingLine },
        }),
      });

      expect(result).toEqual([
        {
          source: 'z-ls/parser',
          code: 'missingClosingBrace',
          severity: DiagnosticSeverity.Error,
          message: 'brace',
          range: {
            start: { line: embeddingLine, character: 1 },
            end: { line: embeddingLine, character: 2 },
          },
        },
      ]);
    });
  });
});
