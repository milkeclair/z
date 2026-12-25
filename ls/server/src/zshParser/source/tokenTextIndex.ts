import { lowerBound } from '../../util/search';
import { pushStack, type Stack, stackValues } from '../../util/stack';
import type { Token } from '../token';

export type TokenTextIndex = {
  readonly text: string;
  readonly ends: readonly number[];
};

export type TokenTextSource = {
  readonly tokens: readonly Token[];
  readonly tokenText: TokenTextIndex;
};

function tokenEnds(tokens: readonly Token[]): readonly number[] {
  const ends = tokens.reduce<Stack<number> | null>(
    (previous, token) => pushStack((previous?.value ?? 0) + token.value.length, previous),
    null,
  );

  return Array.from(stackValues(ends)).toReversed();
}

/** 物理座標ではなく、字句を連結した論理文字列のUTF-16境界を索引化する。 */
export function createTokenTextIndex(tokens: readonly Token[]): TokenTextIndex {
  return {
    text: tokens.map((token) => token.value).join(''),
    ends: tokenEnds(tokens),
  };
}

function sourceTextEnd(source: TokenTextSource): number {
  const last = source.tokens.length - 1;

  return (source.tokenText.ends[last - 1] ?? 0) + (source.tokens[last]?.value.length ?? 0);
}

/** 回復で短縮された字句列でも、その時点の文字列の末尾を越えない。 */
export function tokenTextFrom(source: TokenTextSource, index: number): string {
  const start = source.tokenText.ends[index - 1] ?? 0;

  return source.tokenText.text.slice(start, sourceTextEnd(source));
}

/** 指定字句からの相対UTF-16長を満たす最初の字句を得る。 */
export function tokenIndexAtLength({
  source,
  index,
  length,
}: {
  readonly source: TokenTextSource;
  readonly index: number;
  readonly length: number;
}): number | null {
  const start = source.tokenText.ends[index - 1] ?? 0;
  const target = start + length;

  if (index < 0 || index >= source.tokens.length || length < 0 || target > sourceTextEnd(source)) {
    return null;
  }

  const found =
    index +
    lowerBound(
      source.tokens.length - index,
      (offset) => source.tokenText.ends[index + offset] < target,
    );

  return found < source.tokens.length ? found : null;
}
