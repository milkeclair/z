import type { Token } from '../lexer/token';
import { type SourceRange, ZeroPosition } from './location';

const ZeroRange: SourceRange = {
  start: ZeroPosition,
  end: ZeroPosition,
};

export function rangeFromTokens(
  tokens: readonly Token[],
  fallback: SourceRange = ZeroRange,
): SourceRange {
  const first = tokens[0];
  const last = tokens[tokens.length - 1];

  if (first && last) {
    return {
      start: first.range.start,
      end: last.range.end,
    };
  } else {
    return fallback;
  }
}
