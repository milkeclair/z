import type { Token } from '../../../../token';
import type { Cursor, ReadResult } from '../../../cursor';

import type { LexerDiagnostic } from '../../../diagnostic';
import { scan } from '../../../scan';
import { readWordPart } from './part';
import { initialWordState } from './state';

type WordBoundary = (cursor: Cursor) => boolean;

type ReadWordContext = {
  readonly sourceFile: string;
  readonly cursor: Cursor;
  readonly isWordBoundary: WordBoundary;
};

type WordReadValue = {
  readonly token: Token;
  readonly diagnostics: readonly LexerDiagnostic[];
};

export function readWord({
  sourceFile,
  cursor,
  isWordBoundary,
}: ReadWordContext): ReadResult<WordReadValue> {
  const start = cursor.position;
  const result = scan({
    initial: initialWordState(cursor),
    isComplete: (progress) => progress.cursor.character === '' || isWordBoundary(progress.cursor),
    advance: (progress) => readWordPart({ sourceFile, progress }),
  });

  return {
    value: {
      token: {
        kind: 'word',
        value: cursor.text.slice(start.offset, result.cursor.position.offset),
        sourceFile,
        range: { start, end: result.cursor.position },
        quoteKind: result.quoteKind,
      },
      diagnostics: result.diagnostics,
    },
    cursor: result.cursor,
  };
}
