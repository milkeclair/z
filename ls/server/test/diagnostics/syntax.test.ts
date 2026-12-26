import { describe, expect, test, vi } from 'vitest';
import { DiagnosticSeverity } from 'vscode-languageserver/node';
import { syntaxDiagnostics } from '../../src/diagnostics/syntax';
import type { AnalysisDiagnostics } from '../../src/zshHydrator/fileHydration';

const DiagnosticRange = {
  start: { offset: 1, line: 0, character: 1 },
  end: { offset: 2, line: 0, character: 2 },
};

const SyntaxInput: AnalysisDiagnostics = {
  lexer: [{ kind: 'unclosedQuote', message: 'quote', sourceFile: 'x.zsh', range: DiagnosticRange }],
  parser: [
    { kind: 'missingClosingBrace', message: 'brace', sourceFile: 'x.zsh', range: DiagnosticRange },
  ],
  documentation: [{ kind: 'invalidParameterDoc', message: 'doc', range: DiagnosticRange }],
};

function isQuoteIgnored(line: number, code?: string): boolean {
  return line === 0 && code === 'unclosedQuote';
}

/** 埋め込まれたコードの範囲を、指定された元文書の行へ投影する。 */
function shiftRange(lineOffset: number, range: AnalysisDiagnostics['lexer'][number]['range']) {
  return {
    start: { ...range.start, line: range.start.line + lineOffset },
    end: { ...range.end, line: range.end.line + lineOffset },
  };
}

describe('syntaxDiagnostics', () => {
  describe('解析段階の異なる診断を表示する場合', () => {
    test('解析段階に応じたsourceと深刻度を返す', () => {
      expect(syntaxDiagnostics(SyntaxInput)).toMatchObject([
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
      const diagnostics = { ...SyntaxInput, documentation: [] };
      const embeddingLine = 3;
      const mapRange = vi.fn(shiftRange.bind(null, embeddingLine));
      const result = syntaxDiagnostics(diagnostics, {
        controls: { matches: isQuoteIgnored },
        mapRange,
      });

      expect(mapRange).toHaveBeenCalledTimes(1);
      expect(mapRange).toHaveBeenCalledWith(DiagnosticRange);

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
