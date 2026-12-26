import type { SourceRange } from '../../source/location';
import type { QuoteKind } from '../../token';

type LexerDiagnosticKind = 'unclosedQuote' | 'unclosedHereDocument';

export type LexerDiagnostic = {
  readonly kind: LexerDiagnosticKind;
  readonly message: string;
  readonly sourceFile: string;
  readonly range: SourceRange;
  readonly quoteKind?: QuoteKind;
};

export function unclosedHereDoc({
  sourceFile,
  delimiter,
  range,
}: {
  readonly sourceFile: string;
  readonly delimiter: string;
  readonly range: SourceRange;
}): LexerDiagnostic {
  return {
    kind: 'unclosedHereDocument',
    message: `Missing here-document delimiter ${delimiter}`,
    sourceFile,
    range,
  };
}
