import { again, done, loop } from '../util/loop';
import { pushStack, type Stack, stackValues } from '../util/stack';
import { ansiEscape } from './ansiEscape';

const Backtick = '`';

export function doubleEscape(char: string): boolean {
  return '$"\\\n'.includes(char) || char === Backtick;
}

type ActiveQuote = '' | "'" | '"' | typeof Backtick | 'ansi';

type WordQuoteProgress = {
  readonly index: number;
  readonly quote: ActiveQuote;
  readonly value: string;
  readonly quoted: boolean;
  readonly bytes: Stack<number> | null;
};

function flushBytes(state: WordQuoteProgress): WordQuoteProgress {
  if (!state.bytes) {
    return state;
  }

  const text = new TextDecoder('utf-8', { ignoreBOM: true }).decode(
    Uint8Array.from(stackValues(state.bytes)).toReversed(),
  );

  return { ...state, value: state.value + text, bytes: null };
}

function readAnsiWordEscape(raw: string, state: WordQuoteProgress): WordQuoteProgress {
  const { index } = state;
  const escaped = ansiEscape(raw, index);

  if (escaped.byte) {
    return {
      ...state,
      index: escaped.end,
      bytes: pushStack(escaped.value.charCodeAt(0), state.bytes),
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

type WordQuoteInput = {
  readonly raw: string;
  readonly commandEnd: (start: number) => number | null;
};

function readQuotedCharacter(
  { raw, commandEnd }: WordQuoteInput,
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
      value: current.value + (quote === Backtick ? char : ''),
    };
  }

  if (!quote && (char === "'" || char === '"' || char === Backtick)) {
    return {
      ...current,
      index: index + 1,
      quote: char,
      quoted: true,
      value: current.value + (char === Backtick ? char : ''),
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
    bytes: null,
  };
  const input = { raw, commandEnd };
  const parsed = loop<WordQuoteProgress, WordQuoteProgress>(initial, (state) =>
    state.index >= raw.length ? done(flushBytes(state)) : again(readQuotedCharacter(input, state)),
  );

  return {
    value: parsed.value,
    quoted: parsed.quoted,
  };
}
