/** オフセットと列はUTF-16単位、行・列は0始まり。範囲の終了位置は含まない。 */
export type SourcePosition = {
  readonly offset: number;
  readonly line: number;
  readonly character: number;
};

export type SourceRange = {
  readonly start: SourcePosition;
  readonly end: SourcePosition;
};

/** 文字列内のUTF-16オフセットによる部分範囲。終端位置は含まない。 */
export type TextExtent = {
  readonly start: number;
  readonly end: number;
};

export const ZeroPosition: SourcePosition = {
  offset: 0,
  line: 0,
  character: 0,
};
