import type { Cursor } from '../../cursor';
import { advance, startsWith } from '../../cursor';
import type { ReadResult } from './result';

export function readNewline(cursor: Cursor): ReadResult<string> {
  const crlf = '\r\n';

  return startsWith(cursor, crlf) ? advance(cursor, crlf.length) : advance(cursor);
}

export function readContinuation(cursor: Cursor): ReadResult<string> {
  return advance(cursor, '\\\n'.length);
}
