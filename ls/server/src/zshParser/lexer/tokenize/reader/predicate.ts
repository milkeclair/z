import type { Cursor } from '../../cursor';
import { current, startsWith } from '../../cursor';

export function isHorizontalWhitespace(char: string): boolean {
  return char === ' ' || char === '\t';
}

export function isNewline(cursor: Cursor): boolean {
  const char = current(cursor);

  return char === '\n' || char === '\r';
}

export function isContinuation(cursor: Cursor): boolean {
  return startsWith(cursor, '\\\n');
}
