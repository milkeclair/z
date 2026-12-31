import { isHorizontalWhitespace } from '../../../../util/isHorizontalWhitespace';
import type { Token } from '../../../token';
import type { Cursor, ReadResult } from '../../cursor';

import { readTextWhile } from './text';

type WhitespaceReadContext = {
  readonly sourceFile: string;
  readonly cursor: Cursor;
};

export function readWhitespace({ sourceFile, cursor }: WhitespaceReadContext): ReadResult<Token> {
  const start = cursor.position;
  const result = readTextWhile({
    cursor,
    shouldContinue: isHorizontalWhitespace,
  });

  return {
    value: {
      kind: 'whitespace',
      value: result.value,
      sourceFile,
      range: { start, end: result.cursor.position },
    },
    cursor: result.cursor,
  };
}
