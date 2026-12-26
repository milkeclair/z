import type { Token } from '../../../token';
import type { Cursor, ReadResult } from '../../cursor';
import { advance, position, startsWith } from '../../cursor';
import { isNewline } from './newline';

type LineKind = 'continuation' | 'newline';

function lineStart(cursor: Cursor): { readonly kind: LineKind; readonly width: number } | null {
  const continuation = '\\\n';
  const crlf = '\r\n';

  if (startsWith(cursor, continuation)) {
    return { kind: 'continuation', width: continuation.length };
  } else if (isNewline(cursor)) {
    return { kind: 'newline', width: startsWith(cursor, crlf) ? crlf.length : 1 };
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

  const result = advance(cursor, line.width);

  return {
    cursor: result.cursor,
    value: {
      kind: line.kind,
      value: result.value,
      sourceFile,
      range: { start: position(cursor), end: position(result.cursor) },
    },
  };
}
