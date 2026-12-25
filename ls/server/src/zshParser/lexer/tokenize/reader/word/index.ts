import type { Token } from '../../../../token';
import type { Cursor } from '../../../cursor';
import { position } from '../../../cursor';
import type { LexerDiagnostic } from '../../../diagnostic';
import { scan } from '../../../scan';
import type { ReadResult } from '../result';
import { readWordDone, readWordStep } from './part';
import type { WordState } from './state';
import { initialWordState } from './state';

export type WordBoundary = (cursor: Cursor) => boolean;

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
  const start = position(cursor);
  const result = scan({
    state: initialWordState(cursor),
    done: (state: WordState) => readWordDone({ isWordBoundary, state }),
    step: (state: WordState) => readWordStep({ sourceFile, state }),
  });

  return {
    value: {
      token: {
        kind: 'word',
        value: cursor.text.slice(start.offset, result.cursor.position.offset),
        sourceFile,
        range: { start, end: position(result.cursor) },
        quoteKind: result.quoteKind,
      },
      diagnostics: result.diagnostics,
    },
    cursor: result.cursor,
  };
}
