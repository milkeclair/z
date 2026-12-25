import type { SourcePosition } from '../../../../source/location';
import type { QuoteKind } from '../../../../token';
import type { LexerDiagnostic } from '../../../diagnostic';
import { createLexerDiagnostic } from '../../../diagnostic';

export function createUnclosedQuoteDiagnostic({
  sourceFile,
  start,
  end,
  quote,
}: {
  readonly sourceFile: string;
  readonly start: SourcePosition;
  readonly end: SourcePosition;
  readonly quote: QuoteKind;
}): LexerDiagnostic {
  return createLexerDiagnostic({
    kind: 'unclosedQuote',
    message: `Unclosed ${quote} quote.`,
    sourceFile,
    start,
    end,
    quoteKind: quote,
  });
}
