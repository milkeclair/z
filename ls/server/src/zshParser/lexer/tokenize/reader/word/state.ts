import type { QuoteKind } from '../../../../token';
import { SpecialCharacters } from '../../../character';
import type { Cursor } from '../../../cursor';
import type { LexerDiagnostic } from '../../../diagnostic';

export type WordState = {
  readonly cursor: Cursor;
  readonly accumulatedText: string;
  readonly quoteKind: QuoteKind;
  readonly diagnostics: readonly LexerDiagnostic[];
};

export function initialWordState(cursor: Cursor): WordState {
  return {
    cursor,
    accumulatedText: SpecialCharacters.empty,
    quoteKind: 'none',
    diagnostics: [],
  };
}
