import type { SourcePosition } from '../../../../source/location';
import { mergeQuoteKinds } from '../../../../token/quoteKind';

import { readQuote } from '../quote';
import { unclosedQuoteDiagnostic } from './diagnostic';
import type { WordState } from './state';

function readQuotedPart({
  sourceFile,
  progress,
  quoteStart,
  quotedPart,
}: {
  readonly sourceFile: string;
  readonly progress: WordState;
  readonly quoteStart: SourcePosition;
  readonly quotedPart: NonNullable<ReturnType<typeof readQuote>>;
}): WordState {
  const nextProgress: WordState = {
    cursor: quotedPart.cursor,
    quoteKind: mergeQuoteKinds(progress.quoteKind, quotedPart.value.quoteKind),
    diagnostics: progress.diagnostics,
  };

  if (!quotedPart.value.closed) {
    return {
      ...nextProgress,
      diagnostics: [
        ...progress.diagnostics,
        unclosedQuoteDiagnostic({
          sourceFile,
          start: quoteStart,
          end: quotedPart.cursor.position,
          quote: quotedPart.value.quoteKind,
        }),
      ],
    };
  } else {
    return nextProgress;
  }
}

export function readWordPart({
  sourceFile,
  progress,
}: {
  readonly sourceFile: string;
  readonly progress: WordState;
}): WordState {
  const quoteStart = progress.cursor.position;
  const quotedPart = readQuote(progress.cursor);

  if (quotedPart !== null) {
    return readQuotedPart({
      sourceFile,
      progress,
      quoteStart,
      quotedPart,
    });
  } else if (progress.cursor.character === '\\') {
    const escapeWidth = 2;

    return {
      cursor: progress.cursor.advance(escapeWidth),
      quoteKind: mergeQuoteKinds(progress.quoteKind, 'backslash'),
      diagnostics: progress.diagnostics,
    };
  } else {
    return {
      cursor: progress.cursor.advance(),
      quoteKind: progress.quoteKind,
      diagnostics: progress.diagnostics,
    };
  }
}
