import type { Token } from '../../../token';
import type { Cursor, ReadResult } from '../../cursor';

import { isNewline } from './newline';

type LineKind = 'continuation' | 'newline';

function lineStart(cursor: Cursor): { readonly kind: LineKind; readonly width: number } | null {
  const continuation = '\\\n';
  const crlf = '\r\n';

  if (cursor.text.startsWith(continuation, cursor.position.offset)) {
    return { kind: 'continuation', width: continuation.length };
  } else if (isNewline(cursor.character)) {
    return {
      kind: 'newline',
      width: cursor.text.startsWith(crlf, cursor.position.offset) ? crlf.length : 1,
    };
  } else {
    return null;
  }
}

/** 行の開始を識別して消費する。行でなければカーソルは進めない。 */
export function readLine({
  cursor,
  sourceFile,
}: {
  readonly cursor: Cursor;
  readonly sourceFile: string;
}): ReadResult<Token> | null {
  const line = lineStart(cursor);

  if (!line) {
    return null;
  }

  const result = cursor.read(line.width);

  return {
    cursor: result.cursor,
    value: {
      kind: line.kind,
      value: result.value,
      sourceFile,
      range: { start: cursor.position, end: result.cursor.position },
    },
  };
}
