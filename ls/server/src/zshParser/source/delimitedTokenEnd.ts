import { type DelimiterKind, delimitedEnd } from '../../zshGrammar/delimiters';
import { type TokenTextSource, tokenIndexAtLength, tokenTextFrom } from './tokenTextIndex';

/** シェルの区切りを論理文字列で探し、閉じた字句の位置へ変換する。 */
export function findDelimitedTokenEnd({
  source,
  index,
  kind,
}: {
  readonly source: TokenTextSource;
  readonly index: number;
  readonly kind: DelimiterKind;
}): number | null {
  const text = tokenTextFrom(source, index);
  const end = delimitedEnd({ text, start: 0, kind });

  return end === null ? null : tokenIndexAtLength({ source, index, length: end });
}
