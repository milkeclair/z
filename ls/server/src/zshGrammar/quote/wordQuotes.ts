import { decodeUtf8 } from '../../util/decodeUtf8';
import { again, done, loop } from '../../util/loop';
import { pushStack, type Stack, stackInsertionOrder } from '../../util/stack';
import { continuedBraceStart } from '../continuation/continuedBraceStart';
import { ansiEscape } from './ansiEscape';
import { isDoubleEscape } from './doubleQuoteEscape';
import { type ShellQuote, shellQuoteBoundary } from './shellQuoteBoundary';

type WordQuoteProgress = {
  readonly index: number;
  readonly quote: ShellQuote;
  readonly value: string;
  readonly quoted: boolean;
  readonly bytes: Stack<number> | null;
};

function flushBytes(quoteProgress: WordQuoteProgress): WordQuoteProgress {
  if (!quoteProgress.bytes) {
    return quoteProgress;
  }

  const text = decodeUtf8(Uint8Array.from(stackInsertionOrder(quoteProgress.bytes)), 'replace');

  return { ...quoteProgress, value: quoteProgress.value + text, bytes: null };
}

function readAnsiEscape(raw: string, quoteProgress: WordQuoteProgress): WordQuoteProgress {
  const { index } = quoteProgress;
  const escaped = ansiEscape(raw, index);

  if (escaped.byte) {
    return {
      ...quoteProgress,
      index: escaped.end,
      bytes: pushStack(escaped.value.charCodeAt(0), quoteProgress.bytes),
    };
  }

  const current = flushBytes(quoteProgress);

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

  if (!quote || isDoubleEscape(next)) {
    const crlf = raw.startsWith('\\\r\n', index);
    const continuation = next === '\n' || crlf;

    return {
      ...current,
      index: index + (crlf ? '\\\r\n'.length : 2),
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
  readonly context: 'word' | 'hereDocument';
};

function readQuotedCharacter(
  { raw, commandEnd, context }: WordQuoteInput,
  quoteProgress: WordQuoteProgress,
): WordQuoteProgress {
  const { index, quote } = quoteProgress;
  const char = raw[index];

  if (quote !== "'" && quote !== 'ansi' && char === '$' && raw[index + 1] === '(') {
    const end = commandEnd(index);

    if (end !== null) {
      const current = flushBytes(quoteProgress);

      return {
        ...current,
        index: end,
        value: current.value + raw.slice(index, end),
      };
    }
  }

  if (quote === 'ansi' && char === '\\') {
    return readAnsiEscape(raw, quoteProgress);
  }

  const current = flushBytes(quoteProgress);
  const continuedBrace =
    quote === '"' && context === 'word' ? continuedBraceStart(raw, index) : null;

  if (continuedBrace !== null) {
    return { ...current, index: continuedBrace };
  }

  if (char === '\\' && quote !== "'") {
    return readWordBackslash(raw, current);
  }

  const boundary = shellQuoteBoundary({ raw, index, quote });

  if (boundary) {
    const preservesBacktick = quote === '`' || boundary.quote === '`';

    return {
      ...current,
      index: index + boundary.width,
      quote: boundary.quote,
      quoted: true,
      value: current.value + (preservesBacktick ? char : ''),
    };
  }

  return { ...current, index: index + 1, value: current.value + char };
}

/** 展開を評価せず、文字列の引用を外す。 */
export function removeWordQuotes(input: WordQuoteInput): {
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
  const parsed = loop<WordQuoteProgress, WordQuoteProgress>(initial, (quoteProgress) =>
    quoteProgress.index >= input.raw.length
      ? done(flushBytes(quoteProgress))
      : again(readQuotedCharacter(input, quoteProgress)),
  );

  return {
    value: parsed.value,
    quoted: parsed.quoted,
  };
}
