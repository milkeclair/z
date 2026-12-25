import type { SourcePosition } from '../../../../source/location';
import { mergeQuoteKinds } from '../../../../token/quoteKind';
import { advanceCursor, current, position } from '../../../cursor';
import { readQuote } from '../quote';
import { createUnclosedQuoteDiagnostic } from './diagnostic';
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
        createUnclosedQuoteDiagnostic({
          sourceFile,
          start: quoteStart,
          end: position(quotedPart.cursor),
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
  const quoteStart = position(progress.cursor);
  const quotedPart = readQuote(progress.cursor);

  if (quotedPart !== null) {
    return readQuotedPart({
      sourceFile,
      progress,
      quoteStart,
      quotedPart,
    });
  } else if (current(progress.cursor) === '\\') {
    const escapeWidth = 2;

    return {
      cursor: advanceCursor(progress.cursor, escapeWidth),
      quoteKind: mergeQuoteKinds(progress.quoteKind, 'backslash'),
      diagnostics: progress.diagnostics,
    };
  } else {
    return {
      cursor: advanceCursor(progress.cursor),
      quoteKind: progress.quoteKind,
      diagnostics: progress.diagnostics,
    };
  }
}
