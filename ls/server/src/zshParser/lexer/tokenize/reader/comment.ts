import type { Token } from '../../../token';
import type { Cursor, ReadResult } from '../../cursor';

import { isNewline } from './newline';
import { readTextWhile } from './text';

type CommentReadContext = {
  readonly sourceFile: string;
  readonly cursor: Cursor;
};

export function readComment({ sourceFile, cursor }: CommentReadContext): ReadResult<Token> {
  const start = cursor.position;
  const result = readTextWhile({
    cursor,
    shouldContinue: (character) => !isNewline(character),
  });

  return {
    value: {
      kind: 'comment',
      value: result.value,
      sourceFile,
      range: { start, end: result.cursor.position },
    },
    cursor: result.cursor,
  };
}
