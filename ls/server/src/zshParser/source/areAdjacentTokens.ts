import type { Token } from '../lexer/token';

export function areAdjacentTokens(left: Token, right: Token): boolean {
  return left.range.end.offset === right.range.start.offset;
}
