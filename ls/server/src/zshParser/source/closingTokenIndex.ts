import { type DelimiterKind, delimitedEnd } from '../../zshGrammar/delimiters';
import type { TokenTextSource } from './tokenTextIndex';

/** シェルの区切りを論理文字列で探し、閉じた字句の位置へ変換する。 */
export function closingTokenIndex({
  source,
  index,
  kind,
}: {
  readonly source: TokenTextSource;
  readonly index: number;
  readonly kind: DelimiterKind;
}): number | null {
  const { text, indexAtLength } = source.tokenText.sliceFrom(source.tokens, index);
  const end = delimitedEnd({ text, start: 0, kind });

  return end === null ? null : indexAtLength(end);
}
