import { appendItems, collectArray } from '../util/collections';
import { again, done, loop } from '../util/loop';
import { ansiEscape } from './ansiEscape';
import { doubleEscape } from './doubleEscape';
import type { HereDocDelimiter } from './hereDocumentTypes';

type DelimiterProgress = {
  readonly index: number;
  readonly quote: string;
  readonly delimiter: string;
  readonly quoted: boolean;
  readonly bytes: ReadonlyArray<number>;
};

function flushDelimiter(state: DelimiterProgress): DelimiterProgress {
  if (state.bytes.length === 0) {
    return state;
  }

  const text = new TextDecoder('utf-8', { ignoreBOM: true }).decode(Uint8Array.from(state.bytes));

  return { ...state, delimiter: state.delimiter + text, bytes: collectArray() };
}

function readAnsiDelimiterEscape(raw: string, state: DelimiterProgress): DelimiterProgress {
  const { index } = state;
  const escaped = ansiEscape(raw, index);

  if (escaped.byte) {
    return {
      ...state,
      index: escaped.end,
      bytes: appendItems(state.bytes, escaped.value.charCodeAt(0)),
    };
  }

  const current = flushDelimiter(state);

  return {
    ...current,
    index: escaped.end,
    delimiter: current.delimiter + escaped.value,
  };
}

function readDelimiterBackslash(raw: string, current: DelimiterProgress): DelimiterProgress {
  const { index, quote } = current;
  const char = raw[index];
  const next = raw[index + 1] ?? '';

  if (!quote || doubleEscape(next)) {
    const continuation = next === '\n' || (next === '\r' && raw[index + 2] === '\n');

    return {
      ...current,
      index: index + (next === '\r' && raw[index + 2] === '\n' ? 3 : 2),
      delimiter: current.delimiter + (continuation ? '' : next),
      quoted: continuation ? current.quoted : true,
    };
  }

  return {
    ...current,
    index: index + 1,
    delimiter: current.delimiter + char,
    quoted: true,
  };
}

function readDelimiterCharacter(
  raw: string,
  commandEnd: (start: number) => number | null,
  state: DelimiterProgress,
): DelimiterProgress {
  const { index, quote } = state;
  const char = raw[index];

  if (quote !== "'" && quote !== 'ansi' && char === '$' && raw[index + 1] === '(') {
    const end = commandEnd(index);

    if (end !== null) {
      const current = flushDelimiter(state);

      return {
        ...current,
        index: end,
        delimiter: current.delimiter + raw.slice(index, end),
      };
    }
  }

  if (!quote && char === '$' && raw[index + 1] === "'") {
    return { ...flushDelimiter(state), index: index + 2, quote: 'ansi', quoted: true };
  }

  if (quote === 'ansi' && char === '\\') {
    return readAnsiDelimiterEscape(raw, state);
  }

  const current = flushDelimiter(state);

  if (char === '\\' && quote !== "'") {
    return readDelimiterBackslash(raw, current);
  }

  if (quote && char === (quote === 'ansi' ? "'" : quote)) {
    return {
      ...current,
      index: index + 1,
      quote: '',
      quoted: true,
      delimiter: current.delimiter + (quote.charCodeAt(0) === 96 ? char : ''),
    };
  }

  if (!quote && (char === "'" || char === '"' || char.charCodeAt(0) === 96)) {
    return {
      ...current,
      index: index + 1,
      quote: char,
      quoted: true,
      delimiter: current.delimiter + (char.charCodeAt(0) === 96 ? char : ''),
    };
  }

  return { ...current, index: index + 1, delimiter: current.delimiter + char };
}

/** 展開を文字列のまま保ち、ヒアドキュメントの終端名から引用を取り除く。 */
export function removeHereDocQuotes(
  raw: string,
  stripTabs: boolean,
  commandEnd: (start: number) => number | null,
): {
  readonly delimiter: string;
  readonly quoted: boolean;
} {
  const initial: DelimiterProgress = {
    index: 0,
    quote: '',
    delimiter: '',
    quoted: false,
    bytes: collectArray(),
  };
  const parsed = loop<DelimiterProgress, DelimiterProgress>(initial, (state) =>
    state.index >= raw.length
      ? done(flushDelimiter(state))
      : again(readDelimiterCharacter(raw, commandEnd, state)),
  );

  return {
    delimiter: stripTabs ? parsed.delimiter.replace(/^\t+/, '') : parsed.delimiter,
    quoted: parsed.quoted,
  };
}

type LogicalLine = {
  readonly index: number;
  readonly line: string;
  readonly physicalStart: boolean;
};

function logicalLine(text: string, start: number, request: HereDocDelimiter): LogicalLine {
  return loop<LogicalLine, LogicalLine>(
    { index: start, line: '', physicalStart: true },
    (state) => {
      const { index, line } = state;

      if (index >= text.length) {
        return done(state);
      }

      const char = text[index];

      if (state.physicalStart && request.stripTabs && char === '\t') {
        return again({ ...state, index: index + 1 });
      }

      const current = { ...state, physicalStart: false };

      if (!request.quoted && char === '\\') {
        const next = text[index + 1];

        if (next === '\n' || (next === '\r' && text[index + 2] === '\n')) {
          return again({ ...current, index: index + (next === '\n' ? 2 : 3) });
        }

        if (next === '\\') {
          return again({ ...current, index: index + 2, line: `${line}\\\\` });
        }
      }

      return char === '\r' || char === '\n'
        ? done(current)
        : again({ ...current, index: index + 1, line: line + char });
    },
  );
}

/** ソース全文を保ちながら、論理的な終端行に対応する物理的な範囲を見つける。 */
export function hereDocEnd(
  text: string,
  start: number,
  request: HereDocDelimiter,
): {
  readonly start: number;
  readonly end: number;
} | null {
  return loop<
    number,
    {
      readonly start: number;
      readonly end: number;
    } | null
  >(start, (index) => {
    if (index >= text.length) {
      return done(null);
    }

    const line = logicalLine(text, index, request);
    const next =
      text[line.index] === '\r' && text[line.index + 1] === '\n'
        ? line.index + 2
        : line.index < text.length
          ? line.index + 1
          : line.index;

    return line.line === request.delimiter ? done({ start: index, end: next }) : again(next);
  });
}
