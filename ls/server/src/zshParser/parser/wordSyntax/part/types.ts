import type { Stack } from '../../../../util/stack';
import type { WordPartNode } from '../../../ast';
import type { SourceRange } from '../../../source/location';
import type { TextRangeIndex } from '../../../source/textRangeIndex';

type WordSource = {
  readonly text: string;
  readonly range: SourceRange;
};

type PartHints = {
  readonly literalEnds?: ReadonlyMap<number, number>;
  readonly processStarts?: ReadonlySet<number>;
};

/** 単語の原文と字句解析済みの範囲は走査中に変更しない。 */
export type WordPartInput = {
  readonly source: WordSource;
  readonly hints?: PartHints;
};

export type IndexedWordSource = {
  readonly text: string;
  readonly rangeAt: TextRangeIndex;
};

export type WordPartScan = Omit<WordPartInput, 'source'> & {
  readonly source: IndexedWordSource;
};

export type ActiveQuote = 'none' | 'single' | 'double' | 'dollarSingle';

/** 走査する文字位置、未確定リテラルの開始、引用状態、確定した部分だけを更新する。 */
export type WordPartProgress = {
  readonly index: number;
  readonly literalStart: number;
  readonly quote: ActiveQuote;
  readonly parts: Stack<WordPartNode> | null;
};

export type ExpansionReadResult = {
  readonly node: WordPartNode;
  readonly nextIndex: number;
};
