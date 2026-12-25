import { again, done, loop } from '../../util/loop';
import { doubleEscape } from '../doubleEscape';
import type { HereDocDelimiter } from '../hereDocumentTypes';
import { removeWordQuotes } from '../wordQuotes';
import type { DelimiterKind } from './progress';

type RegionReader = (text: string, start: number, kind: DelimiterKind) => number | null;

export function decodeHereDocDelimiter(
  raw: string,
  stripTabs: boolean,
  readRegion: RegionReader,
): {
  readonly delimiter: string;
  readonly quoted: boolean;
} {
  const { value, quoted } = removeWordQuotes(raw, (start) => readRegion(raw, start + 1, 'paren'));
  return { delimiter: stripTabs ? value.replace(/^\t+/, '') : value, quoted };
}

function skipHeaderWhitespace(text: string, start: number): number {
  return loop(start, (index) => {
    if (index >= text.length) {
      return done(index);
    }

    if (text[index] === ' ' || text[index] === '\t') {
      return again(index + 1);
    }

    if (text[index] === '\\' && text[index + 1] === '\n') {
      return again(index + 2);
    }

    if (text[index] === '\\' && text[index + 1] === '\r' && text[index + 2] === '\n') {
      return again(index + 3);
    }

    return done(index);
  });
}

function headerWordEnd(text: string, start: number, readRegion: RegionReader): number | null {
  return loop<
    {
      readonly index: number;
      readonly quote: string;
    },
    number | null
  >({ index: start, quote: '' }, (state) => {
    const { index, quote } = state;

    if (index >= text.length) {
      return done(quote ? null : index);
    }

    const char = text[index];

    if (
      quote !== "'" &&
      quote !== 'ansi' &&
      char === '$' &&
      (text[index + 1] === '(' || text[index + 1] === '{')
    ) {
      const end = readRegion(text, index + 1, text[index + 1] === '(' ? 'paren' : 'brace');

      return end === null ? done(null) : again({ ...state, index: end });
    }

    if (char === '\\' && quote !== "'") {
      const width = quote === 'ansi' || !quote || doubleEscape(text[index + 1] ?? '') ? 2 : 1;

      return again({ ...state, index: index + width });
    }

    if (!quote && char === '$' && text[index + 1] === "'") {
      return again({ quote: 'ansi', index: index + 2 });
    }

    if (quote) {
      return again({
        index: index + 1,
        quote: char === (quote === 'ansi' ? "'" : quote) ? '' : quote,
      });
    }

    if (char === "'" || char === '"' || char.charCodeAt(0) === 96) {
      return again({ quote: char, index: index + 1 });
    }

    return ' \t\r\n;|&()<>'.includes(char) ? done(index) : again({ ...state, index: index + 1 });
  });
}

/** 内容をシェル構文として扱わず、引用された終端名を読む。 */
export function readHereDocHeader(
  text: string,
  start: number,
  readRegion: RegionReader,
): (HereDocDelimiter & { readonly end: number }) | null {
  const stripTabs = text[start + 2] === '-';
  const first = skipHeaderWhitespace(text, start + (stripTabs ? 3 : 2));

  if (text[first] === '#') {
    return null;
  }

  const end = headerWordEnd(text, first, readRegion);

  return end === null || end === first
    ? null
    : { ...decodeHereDocDelimiter(text.slice(first, end), stripTabs, readRegion), stripTabs, end };
}
