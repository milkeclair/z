import { isHorizontalWhitespace } from '../../../../util/isHorizontalWhitespace';
import type { Cursor } from '../../cursor';
import { current } from '../../cursor';
import { readOperatorPrefix } from '../../operator';
import { isNewline } from './newline';

export function isWordBoundary(cursor: Cursor): boolean {
  return (
    isHorizontalWhitespace(current(cursor)) ||
    isNewline(cursor) ||
    readOperatorPrefix(cursor.text, cursor.position.offset) !== null
  );
}
