import { appendItems, collectArray } from '../util/collections';
import { again, done, loop } from '../util/loop';
import { ansiEscape } from './ansiEscape';
import { doubleEscape } from './doubleEscape';

type WordQuoteProgress = {
  readonly index: number;
  readonly quote: string;
  readonly value: string;
  readonly quoted: boolean;
  readonly bytes: ReadonlyArray<number>;
};

function flushBytes(state: WordQuoteProgress): WordQuoteProgress {
  if (state.bytes.length === 0) {
    return state;
  }

  const text = new TextDecoder('utf-8', { ignoreBOM: true }).decode(Uint8Array.from(state.bytes));

  return { ...state, value: state.value + text, bytes: collectArray() };
}

function readAnsiWordEscape(raw: string, state: WordQuoteProgress): WordQuoteProgress {
  const { index } = state;
  const escaped = ansiEscape(raw, index);

  if (escaped.byte) {
    return {
      ...state,
      index: escaped.end,
      bytes: appendItems(state.bytes, escaped.value.charCodeAt(0)),
    };
  }

  const current = flushBytes(state);

  return {
    ...current,
    index: escaped.end,
    value: current.value + escaped.value,
  };
}

function readWordBackslash(raw: string, current: WordQuoteProgress): WordQuoteProgress {
  const { index, quote } = current;
  const char = raw[index];
  const next = raw[index + 1] ?? '';

  if (!quote || doubleEscape(next)) {
    const continuation = next === '\n' || (next === '\r' && raw[index + 2] === '\n');

    return {
      ...current,
      index: index + (next === '\r' && raw[index + 2] === '\n' ? 3 : 2),
      value: current.value + (continuation ? '' : next),
      quoted: continuation ? current.quoted : true,
    };
  }

  return {
    ...current,
    index: index + 1,
    value: current.value + char,
    quoted: true,
  };
}

function readQuotedCharacter(
  raw: string,
  commandEnd: (start: number) => number | null,
  state: WordQuoteProgress,
): WordQuoteProgress {
  const { index, quote } = state;
  const char = raw[index];

  if (quote !== "'" && quote !== 'ansi' && char === '$' && raw[index + 1] === '(') {
    const end = commandEnd(index);

    if (end !== null) {
      const current = flushBytes(state);

      return {
        ...current,
        index: end,
        value: current.value + raw.slice(index, end),
      };
    }
  }

  if (!quote && char === '$' && raw[index + 1] === "'") {
    return { ...flushBytes(state), index: index + 2, quote: 'ansi', quoted: true };
  }

  if (quote === 'ansi' && char === '\\') {
    return readAnsiWordEscape(raw, state);
  }

  const current = flushBytes(state);

  if (char === '\\' && quote !== "'") {
    return readWordBackslash(raw, current);
  }

  if (quote && char === (quote === 'ansi' ? "'" : quote)) {
    return {
      ...current,
      index: index + 1,
      quote: '',
      quoted: true,
      value: current.value + (quote.charCodeAt(0) === 96 ? char : ''),
    };
  }

  if (!quote && (char === "'" || char === '"' || char.charCodeAt(0) === 96)) {
    return {
      ...current,
      index: index + 1,
      quote: char,
      quoted: true,
      value: current.value + (char.charCodeAt(0) === 96 ? char : ''),
    };
  }

  return { ...current, index: index + 1, value: current.value + char };
}

/** 展開を評価せず、文字列の引用を外す。 */
export function removeWordQuotes(
  raw: string,
  commandEnd: (start: number) => number | null,
): {
  readonly value: string;
  readonly quoted: boolean;
} {
  const initial: WordQuoteProgress = {
    index: 0,
    quote: '',
    value: '',
    quoted: false,
    bytes: collectArray(),
  };
  const parsed = loop<WordQuoteProgress, WordQuoteProgress>(initial, (state) =>
    state.index >= raw.length
      ? done(flushBytes(state))
      : again(readQuotedCharacter(raw, commandEnd, state)),
  );

  return {
    value: parsed.value,
    quoted: parsed.quoted,
  };
}
