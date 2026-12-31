import type { SourceRange } from '../../../src/zshParser/source/location';
import { parseSource } from '../../support/parseSource';

/** 原文の字句と、同じ入力から得た構文ノードの範囲を照合する。 */
export function parse(input: string) {
  const result = parseSource(input, 'test.zsh');

  return {
    ast: result.ast,
    tokens: result.tokens,
    diagnostics: result.diagnostics,
    lexer: { tokens: result.lexerTokens, diagnostics: result.lexerDiagnostics },
    tokensInRange(range: SourceRange) {
      return result.tokens.filter(
        (token) =>
          range.start.offset < token.range.end.offset &&
          token.range.start.offset < range.end.offset,
      );
    },
  };
}
