import { describe, expect, test } from 'vitest';
import { formatDiagnostics } from '../../src/diagnostics/format';
import { Lexer } from '../../src/zshParser/lexer';
import { Parser } from '../../src/zshParser/parser';

function warnings(source: string) {
  const { tokens } = Lexer.tokenize(source);
  const { ast } = Parser.parse(tokens);

  return formatDiagnostics({ tokens, eof: ast.syntax.eof.range.start });
}

describe('formatDiagnostics', () => {
  describe('構文上の空白とファイル終端を調べる場合', () => {
    test('CRLFを含む行の空白と最終改行の診断を出現順に返す', () => {
      const source = '\r\n  \r\nprint ok\n  ';

      expect(warnings(source)).toMatchObject([
        {
          code: 'empty-line',
          range: { start: { line: 0, character: 0 }, end: { line: 0, character: 0 } },
        },
        {
          code: 'empty-line',
          range: { start: { line: 1, character: 0 }, end: { line: 1, character: 2 } },
        },
        {
          code: 'empty-line',
          range: { start: { line: 3, character: 0 }, end: { line: 3, character: 2 } },
        },
        {
          code: 'final-newline',
          range: { start: { line: 3, character: 2 }, end: { line: 3, character: 2 } },
        },
      ]);
    });

    test('引用内とhere-document本文の空白を診断しない', () => {
      const source = 'echo "first\n  \nlast"\ncat <<EOF\n  \nEOF\n';

      expect(warnings(source)).toEqual([]);
    });
  });
});
