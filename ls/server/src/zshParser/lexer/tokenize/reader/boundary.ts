import { isHorizontalWhitespace } from '../../../../util/isHorizontalWhitespace';
import type { Cursor } from '../../cursor';

import { readOperatorPrefix } from '../../operator';
import { isNewline } from './newline';

export function isWordBoundary(cursor: Cursor): boolean {
  return (
    isHorizontalWhitespace(cursor.character) ||
    isNewline(cursor.character) ||
    readOperatorPrefix(cursor.text, cursor.position.offset) !== null
  );
}
