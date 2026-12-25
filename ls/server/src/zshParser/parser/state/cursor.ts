import type { Token } from '../../lexer';
import type { ParseState } from './types';

type TokenCursor = {
  readonly source: Pick<ParseState['source'], 'tokens' | 'eof'>;
  readonly index: number;
};

export function currentToken(cursor: TokenCursor): Token {
  return cursor.source.tokens[cursor.index] ?? cursor.source.eof;
}

export function advanceState(parseState: ParseState, count = 1): ParseState {
  return {
    ...parseState,
    index: Math.min(parseState.index + count, parseState.source.tokens.length - 1),
  };
}

/** 現在の字句位置までに消費した範囲を返す。構文終端が手前の場合は明示できる。 */
export function tokenSlice(
  cursor: { readonly source: Pick<TokenCursor['source'], 'tokens'>; readonly index: number },
  extent: { readonly start: number; readonly endExclusive?: number },
): readonly Token[] {
  return cursor.source.tokens.slice(extent.start, extent.endExclusive ?? cursor.index);
}
