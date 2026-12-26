export type SourceSpan = {
  readonly start: number;
  readonly end: number;
};

export type DecodedLiteral = {
  readonly text: string;
  readonly spans: readonly SourceSpan[];
  readonly end: number;
  readonly unterminated?: true;
};
