import { delimitedEnd } from '../../../../../zshGrammar/delimiters';
import { shellQuoteBoundary } from '../../../../../zshGrammar/quote/shellQuoteBoundary';
import type { Cursor, ReadResult } from '../../../cursor';
import { advanceCursor } from '../../../cursor';

type QuoteReadKind = 'single' | 'double' | 'dollarSingle' | 'backtick';

type QuoteReadValue = {
  readonly closed: boolean;
  readonly quoteKind: QuoteReadKind;
};

function readQuoted(cursor: Cursor, quoteKind: QuoteReadKind): ReadResult<QuoteReadValue> {
  const end = delimitedEnd({ text: cursor.text, start: cursor.position.offset, kind: quoteKind });
  const nextCursor = advanceCursor(cursor, (end ?? cursor.text.length) - cursor.position.offset);

  return {
    value: { closed: end !== null, quoteKind },
    cursor: nextCursor,
  };
}

export function readQuote(cursor: Cursor): ReadResult<QuoteReadValue> | null {
  const boundary = shellQuoteBoundary({
    raw: cursor.text,
    index: cursor.position.offset,
    quote: '',
  });

  switch (boundary?.quote) {
    case '`':
      return readQuoted(cursor, 'backtick');
    case 'ansi':
      return readQuoted(cursor, 'dollarSingle');
    case "'":
      return readQuoted(cursor, 'single');
    case '"':
      return readQuoted(cursor, 'double');
    default:
      return null;
  }
}
