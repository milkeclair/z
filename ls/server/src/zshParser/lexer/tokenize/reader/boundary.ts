import type { Cursor } from '../../cursor';
import { current } from '../../cursor';
import { readOperatorPrefix } from '../../operator';
import { isHorizontalWhitespace, isNewline } from './predicate';

export function isWordBoundary(cursor: Cursor): boolean {
  return (
    isHorizontalWhitespace(current(cursor)) ||
    isNewline(cursor) ||
    readOperatorPrefix(cursor.text, cursor.position.offset) !== null
  );
}
