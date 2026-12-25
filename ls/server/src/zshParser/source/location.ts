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

export const ZeroPosition: SourcePosition = {
  offset: 0,
  line: 0,
  character: 0,
};
