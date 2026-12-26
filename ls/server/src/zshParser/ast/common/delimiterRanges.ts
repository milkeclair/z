import type { SourceRange } from '../../source/location';

/** 実際に現れた開始記号と、入力が完成していれば終端記号の位置を保持する。 */
export type DelimiterRanges = {
  readonly open: SourceRange;
  readonly close: SourceRange | null;
};
