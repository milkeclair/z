import type { QuoteKind } from '../../../../token';
import type { Cursor } from '../../../cursor';
import type { LexerDiagnostic } from '../../../diagnostic';

export type WordState = {
  readonly cursor: Cursor;
  readonly quoteKind: QuoteKind;
  readonly diagnostics: readonly LexerDiagnostic[];
};

export function initialWordState(cursor: Cursor): WordState {
  return {
    cursor,
    quoteKind: 'none',
    diagnostics: [],
  };
}
