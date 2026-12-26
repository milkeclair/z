/** 文字列内のUTF-16オフセットによる部分範囲。終端位置は含まない。 */
export type TextExtent = {
  readonly start: number;
  readonly end: number;
};
