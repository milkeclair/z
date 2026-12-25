import { delimitedEnd } from '../../../../../zshGrammar/delimiters';
import type { Cursor } from '../../../cursor';
import { advanceCursor, current, startsWith } from '../../../cursor';
import type { ReadResult } from '../result';

type QuoteReadKind = 'single' | 'double' | 'dollarSingle' | 'backtick';

type QuoteReadValue = {
  readonly closed: boolean;
  readonly quoteKind: QuoteReadKind;
};

function readQuoted(cursor: Cursor, quoteKind: QuoteReadKind): ReadResult<QuoteReadValue> {
  const end = delimitedEnd(cursor.text, cursor.position.offset, quoteKind);
  const nextCursor = advanceCursor(cursor, (end ?? cursor.text.length) - cursor.position.offset);

  return {
    value: { closed: end !== null, quoteKind },
    cursor: nextCursor,
  };
}

export function readQuote(cursor: Cursor): ReadResult<QuoteReadValue> | null {
  if (current(cursor) === '`') {
    return readQuoted(cursor, 'backtick');
  } else if (startsWith(cursor, "$'")) {
    return readQuoted(cursor, 'dollarSingle');
  } else if (current(cursor) === "'") {
    return readQuoted(cursor, 'single');
  } else if (current(cursor) === '"') {
    return readQuoted(cursor, 'double');
  } else {
    return null;
  }
}
