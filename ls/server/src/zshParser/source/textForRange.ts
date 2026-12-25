import { numberRange } from '../../util/numberRange';
import { lowerBound } from '../../util/search';
import { takeWhile } from '../../util/takeWhile';
import type { Token } from '../token';
import type { SourceRange } from './location';

/** 原文順に並んだ字句列の、指定範囲に重なる部分だけを復元する。 */
export function textForRange(tokens: readonly Token[], range: SourceRange): string {
  const first = lowerBound(
    tokens.length,
    (index) => tokens[index].range.end.offset <= range.start.offset,
  );

  return takeWhile(
    numberRange({ start: first, end: tokens.length }).map((index) => tokens[index]),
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
