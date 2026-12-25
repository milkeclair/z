import type { Token } from '../../lexer';
import type { ParseState } from './types';

export function currentToken(state: ParseState): Token {
  return state.source.tokens[state.index] ?? state.source.eof;
}

export function advanceState(state: ParseState, count = 1): ParseState {
  return {
    ...state,
    index: Math.min(state.index + count, state.source.tokens.length - 1),
  };
}

/** 現在の字句位置までに消費した範囲を返す。構文終端が手前の場合は明示できる。 */
export function tokenSlice(
  state: ParseState,
  extent: { readonly start: number; readonly endExclusive?: number },
): readonly Token[] {
  return state.source.tokens.slice(extent.start, extent.endExclusive ?? state.index);
}
