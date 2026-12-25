import { again, done, loop } from '../../util/loop';
import type { HereDocDelimiter } from '../hereDocument';
import { doubleEscape } from '../wordQuotes';
import { decodeDelimiter } from './decodeDelimiter';
import type { DelimiterKind } from './progress';
import type { RegionReader } from './regionReader';

type HeaderQuote = '' | "'" | '"' | '`' | 'ansi';

type HeaderCursor = {
  readonly index: number;
  readonly quote: HeaderQuote;
};

type HeaderInput = {
  readonly text: string;
  readonly readRegion: RegionReader;
};

const CONTINUED_LF = '\\\n';
const CONTINUED_CRLF = '\\\r\n';

function skipHeaderWhitespace(text: string, start: number): number {
  return loop(start, (index) => {
    if (text[index] === ' ' || text[index] === '\t') {
      return again(index + 1);
    }

    if (text.startsWith(CONTINUED_LF, index)) {
      return again(index + CONTINUED_LF.length);
    }

    if (text.startsWith(CONTINUED_CRLF, index)) {
      return again(index + CONTINUED_CRLF.length);
    }

    return done(index);
  });
}

/** 引用の外側と二重引用・バッククォートでは、入れ子の展開をひとまとまりに読む。 */
function expansionKind(text: string, cursor: HeaderCursor): DelimiterKind | null {
  if (cursor.quote === "'" || cursor.quote === 'ansi' || text[cursor.index] !== '$') {
    return null;
  }

  switch (text[cursor.index + 1]) {
    case '(':
      return 'paren';
    case '{':
      return 'brace';
    default:
      return null;
  }
}

function quoteAfter(char: string, quote: HeaderQuote): HeaderQuote {
  if (quote) {
    const closer = quote === 'ansi' ? "'" : quote;

    return char === closer ? '' : quote;
  }

  if (char === "'" || char === '"' || char === '`') {
    return char;
  }

  return '';
}

/** 終端名の単語境界まで進み、引用や入れ子の構文が閉じていなければnullを返す。 */
function headerWordEnd(input: HeaderInput, start: number): number | null {
  const { text, readRegion } = input;

  return loop<HeaderCursor, number | null>({ index: start, quote: '' }, (cursor) => {
    const { index, quote } = cursor;

    if (index >= text.length) {
      return done(quote ? null : index);
    }

    const char = text[index];
    const expansion = expansionKind(text, cursor);

    if (expansion) {
      const end = readRegion({ text, start: index + 1, kind: expansion });

      return end === null ? done(null) : again({ ...cursor, index: end });
    }

    if (char === '\\' && quote !== "'") {
      const width = quote === 'ansi' || !quote || doubleEscape(text[index + 1] ?? '') ? 2 : 1;

      return again({ ...cursor, index: index + width });
    }

    if (!quote && char === '$' && text[index + 1] === "'") {
      return again({ quote: 'ansi', index: index + 2 });
    }

    if (!quote && ' \t\r\n;|&()<>'.includes(char)) {
      return done(index);
    }

    return again({ index: index + 1, quote: quoteAfter(char, quote) });
  });
}

/** 内容をシェル構文として扱わず、引用された終端名を読む。 */
export function readHeader(
  input: HeaderInput,
  start: number,
): (HereDocDelimiter & { readonly end: number }) | null {
  const { text, readRegion } = input;
  const stripTabs = text[start + 2] === '-';
  const operatorWidth = stripTabs ? '<<-'.length : '<<'.length;
  const first = skipHeaderWhitespace(text, start + operatorWidth);

  if (text[first] === '#') {
    return null;
  }

  const end = headerWordEnd(input, first);

  return end === null || end === first
    ? null
    : {
        ...decodeDelimiter({ raw: text.slice(first, end), shouldStripTabs: stripTabs, readRegion }),
        stripTabs,
        end,
      };
}
