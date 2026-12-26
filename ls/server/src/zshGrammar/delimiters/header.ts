import { again, done, type LoopStep, loop } from '../../util/loop';
import type { HereDocDelimiter } from '../hereDocument/contracts';
import { isDoubleEscape } from '../quote/doubleQuoteEscape';
import { type ShellQuote, shellQuoteBoundary } from '../quote/shellQuoteBoundary';
import { decodeDelimiter } from './decodeDelimiter';
import type { DelimiterKind } from './progress';
import type { RegionReader } from './regionReader';

type HeaderCursor = {
  readonly index: number;
  readonly quote: ShellQuote;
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

/** 終端名を構成する字句単位で進み、引用と展開の状態を次の読取りに渡す。 */
function headerWordStep(
  input: HeaderInput,
  cursor: HeaderCursor,
): LoopStep<HeaderCursor, number | null> {
  const { text, readRegion } = input;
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
    const width = quote === 'ansi' || !quote || isDoubleEscape(text[index + 1] ?? '') ? 2 : 1;

    return again({ ...cursor, index: index + width });
  }

  const boundary = shellQuoteBoundary({ raw: text, index, quote });

  if (boundary) {
    return again({ quote: boundary.quote, index: index + boundary.width });
  }

  return !quote && ' \t\r\n;|&()<>'.includes(char)
    ? done(index)
    : again({ ...cursor, index: index + 1 });
}

/** 終端名の単語境界まで進み、引用や入れ子の構文が閉じていなければnullを返す。 */
function headerWordEnd(input: HeaderInput, start: number): number | null {
  return loop<HeaderCursor, number | null>({ index: start, quote: '' }, (cursor) =>
    headerWordStep(input, cursor),
  );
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
