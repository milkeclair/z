import { takeWhile } from '../../util/collections';
import type { Token } from '../lexer/token';
import type { SourceRange } from './location';

export function textForRange(tokens: readonly Token[], range: SourceRange): string {
  return takeWhile(
    Iterator.from(tokens).filter((token) => token.range.end.offset > range.start.offset),
    (token) => token.range.start.offset < range.end.offset,
  )
    .map((token) =>
      token.value.slice(
        Math.max(0, range.start.offset - token.range.start.offset),
        Math.min(token.value.length, range.end.offset - token.range.start.offset),
      ),
    )
    .toArray()
    .join('');
}
