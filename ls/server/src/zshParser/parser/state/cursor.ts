import type { Token } from '../../lexer';
import type { ParseState } from './types';

type Cursor = {
  readonly parseState: ParseState;
  readonly token: Token;
  readonly advance: typeof advance;
  readonly consumed: typeof consumed;
};

export function tokenCursor(parseState: ParseState): Cursor {
  const token = parseState.source.tokens[parseState.index] ?? parseState.source.eof;

  return { parseState, token, advance, consumed };
}

function advance(this: Cursor, count = 1): ParseState {
  const { parseState } = this;

  return {
    ...parseState,
    index: Math.min(parseState.index + count, parseState.source.tokens.length - 1),
  };
}

/** 現在の字句位置までに消費した範囲を返す。構文終端が手前の場合は明示できる。 */
function consumed(
  this: Cursor,
  extent: { readonly start: number; readonly endExclusive?: number },
): readonly Token[] {
  const { parseState } = this;

  return parseState.source.tokens.slice(extent.start, extent.endExclusive ?? parseState.index);
}
