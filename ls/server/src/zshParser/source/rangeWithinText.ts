import type { SourceRange } from './location';
import { createTextRangeIndex } from './textRangeIndex';

type SourceText = {
  readonly range: SourceRange;
  readonly text: string;
};

type TextExtent = {
  readonly start: number;
  readonly end: number;
};

/** 一度だけ部分範囲を求める場合も、繰り返し取得する場合と同じ座標規則を使う。 */
export function rangeWithinText(source: SourceText, extent: TextExtent): SourceRange {
  const { range, text } = source;
  const rangeAt = createTextRangeIndex(range.start, text);

  return rangeAt(text.slice(0, extent.start).length, text.slice(0, extent.end).length);
}
