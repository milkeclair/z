import type { SourceRange } from './location';
import { createTextRangeIndex } from './textRangeIndex';

/** 一度だけ部分範囲を求める場合も、繰り返し取得する場合と同じ座標規則を使う。 */
export function rangeWithinText(
  range: SourceRange,
  text: string,
  startOffset: number,
  endOffset: number,
): SourceRange {
  const rangeAt = createTextRangeIndex(range.start, text);

  return rangeAt(text.slice(0, startOffset).length, text.slice(0, endOffset).length);
}
