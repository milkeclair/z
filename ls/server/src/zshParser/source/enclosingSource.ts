import type { Token } from '../token';
import { enclosingRange } from './enclosingRange';
import type { SourceRange } from './location';
import { rangeFromTokens } from './rangeFromTokens';
import { textForRange } from './textForRange';

/** 消費した字句に子の原文範囲を合わせ、範囲が伸びた場合は元の字句列から復元する。 */
export function enclosingSource({
  tokens,
  consumed,
  fallback,
  children,
}: {
  readonly tokens: readonly Token[];
  readonly consumed: readonly Token[];
  readonly fallback: SourceRange;
  readonly children: readonly { readonly range: SourceRange }[];
}): { readonly raw: string; readonly range: SourceRange } {
  const consumedRange = rangeFromTokens(consumed, fallback);
  const range = enclosingRange(consumedRange, children);
  const raw =
    range.end.offset === consumedRange.end.offset
      ? consumed.map((token) => token.value).join('')
      : textForRange(tokens, range);

  return { raw, range };
}
