import { again, done, loop } from '../util/loop';
import { ansiEscape } from '../zshGrammar/ansiEscape';
import { doubleEscape } from '../zshGrammar/wordQuotes';
import type { WordNode } from '../zshParser/ast';
import type { DecodedLiteral } from './literalTypes';
import { type LiteralWriter, literalWriter } from './literalWriter';

type Quote = '' | "'" | '"' | 'ansi';

type LiteralCursor = {
  readonly index: number;
  readonly quote: Quote;
};

type LiteralInput = {
  readonly raw: string;
  readonly writer: LiteralWriter;
};

function readAnsiEscape(
  { raw, writer }: LiteralInput,
  cursor: LiteralCursor,
): LiteralCursor | null {
  const { index } = cursor;
  const escaped = ansiEscape(raw, index);

  if (!escaped.valid) {
    return null;
  }

  if (escaped.byte) {
    writer.appendByte({ value: escaped.value.charCodeAt(0), start: index, end: escaped.end });

    return { ...cursor, index: escaped.end };
  }

  if (!writer.flushBytes()) {
    return null;
  }

  writer.append({ text: escaped.value, source: { start: index, end: escaped.end } });

  return { ...cursor, index: escaped.end };
}

const CONTINUED_LF = '\\\n';
const CONTINUED_CRLF = '\\\r\n';

function readBackslash({ raw, writer }: LiteralInput, cursor: LiteralCursor): LiteralCursor | null {
  const { index, quote } = cursor;
  const next = raw[index + 1];

  if (next === undefined) {
    return null;
  }

  if (!quote || doubleEscape(next)) {
    if (raw.startsWith(CONTINUED_LF, index)) {
      return { ...cursor, index: index + CONTINUED_LF.length };
    }

    if (raw.startsWith(CONTINUED_CRLF, index)) {
      return { ...cursor, index: index + CONTINUED_CRLF.length };
    }

    writer.append({ text: next, source: { start: index, end: index + 2 } });

    return { ...cursor, index: index + 2 };
  }

  writer.append({ text: raw[index], source: { start: index, end: index + 1 } });

  return { ...cursor, index: index + 1 };
}

function readCharacter(input: LiteralInput, cursor: LiteralCursor): LiteralCursor | null {
  const { raw, writer } = input;
  const { index, quote } = cursor;
  const char = raw[index];

  if (quote === 'ansi' && char === '\\') {
    return readAnsiEscape(input, cursor);
  }

  if (!writer.flushBytes()) {
    return null;
  }

  if (!quote && char === '$' && raw[index + 1] === "'") {
    writer.markEnd(index + 2);

    return { index: index + 2, quote: 'ansi' };
  }

  if (char === '\\' && quote !== "'") {
    return readBackslash(input, cursor);
  }

  const closer = quote === 'ansi' ? "'" : quote;

  if (quote && char === closer) {
    writer.markEnd(index);

    return { index: index + 1, quote: '' };
  }

  if (!quote && (char === "'" || char === '"')) {
    writer.markEnd(index + 1);

    return { index: index + 1, quote: char };
  }

  writer.append({ text: char, source: { start: index, end: index + 1 } });

  return { ...cursor, index: index + 1 };
}

/** UTF-16の各単位に対応する物理的な範囲を保ち、静的なシェルの引用を取り除く。 */
export function decodeLiteral(
  word: Pick<WordNode, 'raw' | 'parts'>,
  shouldAllowUnterminated = false,
): DecodedLiteral | null {
  if (word.parts.some((part) => part.kind !== 'stringLiteral')) {
    return null;
  }

  const { raw } = word;
  const writer = literalWriter();
  const input = { raw, writer };

  return loop<LiteralCursor, DecodedLiteral | null>({ index: 0, quote: '' }, (cursor) => {
    if (cursor.index >= raw.length) {
      if (cursor.quote && !shouldAllowUnterminated) {
        return done(null);
      }

      return done(writer.finish(cursor.quote !== ''));
    }

    const next = readCharacter(input, cursor);

    return next ? again(next) : done(null);
  });
}

/** 元ソースとの位置対応を保ちながら、復号済みの名前付き引数から接頭辞を取り除く。 */
export function literalValue(source: DecodedLiteral, prefix: number): DecodedLiteral {
  return { ...source, text: source.text.slice(prefix), spans: source.spans.slice(prefix) };
}
