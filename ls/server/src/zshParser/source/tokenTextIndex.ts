import { lowerBound } from '../../util/search';
import type { Token } from '../token';

type TokenSlice = {
  readonly text: string;
  readonly indexAtLength: (length: number) => number | null;
};

export type TokenTextIndex = {
  readonly sliceFrom: (tokens: readonly Token[], index: number) => TokenSlice;
  readonly text: string;
  readonly ends: readonly number[];
};

export type TokenTextSource = {
  readonly tokens: readonly Token[];
  readonly tokenText: TokenTextIndex;
};

/** 物理座標ではなく、字句を連結した論理文字列のUTF-16境界を一度の走査で索引化する。 */
export function indexTokenText(tokens: readonly Token[]): TokenTextIndex {
  const values: string[] = [];
  const ends: number[] = [];

  for (const token of tokens) {
    const value = token.value;
    values.push(value);
    ends.push((ends[ends.length - 1] ?? 0) + value.length);
  }

  const text = values.join('');

  return {
    text,
    ends,
    sliceFrom: (current, index) => sliceFrom({ text, ends }, { tokens: current, index }),
  };
}

/** 回復中は字句列が短くなるため、切り出しと終端検索に同じ論理範囲を使う。 */
function sliceFrom(
  { text, ends }: Pick<TokenTextIndex, 'text' | 'ends'>,
  { tokens, index }: { readonly tokens: readonly Token[]; readonly index: number },
): TokenSlice {
  const last = tokens.length - 1;
  const end = (ends[last - 1] ?? 0) + (tokens[last]?.value.length ?? 0);
  const start = ends[index - 1] ?? 0;
  const count = tokens.length - index;

  function indexAtLength(length: number): number | null {
    const target = start + length;

    if (index < 0 || count <= 0 || length < 0 || target > end) {
      return null;
    }

    const offset = lowerBound(count, (relative) => ends[index + relative] < target);

    return offset < count ? index + offset : null;
  }

  return { text: text.slice(start, end), indexAtLength };
}
