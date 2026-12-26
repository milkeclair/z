import type { Cursor } from '../../cursor';
import { current } from '../../cursor';

export function isNewline(cursor: Cursor): boolean {
  const char = current(cursor);

  return char === '\n' || char === '\r';
}
