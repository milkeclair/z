import type { Token } from '../../../token';
import type { Cursor, ReadResult } from '../../cursor';
import { advance, position, startsWith } from '../../cursor';

type LineKind = 'continuation' | 'newline';

function lineWidth(kind: LineKind, cursor: Cursor): number {
  if (kind === 'continuation') {
    return '\\\n'.length;
  }

  const crlf = '\r\n';

  return startsWith(cursor, crlf) ? crlf.length : 1;
}

export function readLine({
  kind,
  cursor,
  sourceFile,
}: {
  readonly kind: LineKind;
  readonly cursor: Cursor;
  readonly sourceFile: string;
}): ReadResult<Token> {
  const result = advance(cursor, lineWidth(kind, cursor));

  return {
    cursor: result.cursor,
    value: {
      kind,
      value: result.value,
      sourceFile,
      range: { start: position(cursor), end: position(result.cursor) },
    },
  };
}
