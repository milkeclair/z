import type { Stack } from '../../../../util/stack';
import type { ListNode, WordPartNode } from '../../../ast';
import type { SourceRange } from '../../../source/location';
import type { TextRangeIndex } from '../../../source/textRangeIndex';

export type WordContext = {
  readonly readBody?: (raw: string, range: SourceRange) => ListNode | null;
};

type WordSource = {
  readonly text: string;
  readonly range: SourceRange;
};

type PartHints = {
  readonly literalEnds?: ReadonlyMap<number, number>;
  readonly processStarts?: ReadonlySet<number>;
};

/** 単語の原文、構文解析の接続、字句解析済みの範囲は走査中に変更しない。 */
export type WordPartInput = {
  readonly source: WordSource;
  readonly context: WordContext;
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
