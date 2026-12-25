import { numberRange } from '../util/collections';
import { again, done, loop } from '../util/loop';
import { pushStack, type Stack, stackValues } from '../util/stack';
import { ansiEscape } from '../zshGrammar/ansiEscape';
import { doubleEscape } from '../zshGrammar/doubleEscape';
import type { WordNode } from '../zshParser/ast';

export type SourceSpan = {
  readonly start: number;
  readonly end: number;
};

export type DecodedLiteral = {
  readonly text: string;
  readonly spans: readonly SourceSpan[];
  readonly end: number;
  readonly unterminated?: true;
};

type EncodedByte = {
  readonly value: number;
  readonly start: number;
  readonly end: number;
};

type LiteralOutput = {
  readonly text: string;
  readonly contentEnd: number;
  readonly spans: Stack<SourceSpan> | null;
};

type Quote = '' | "'" | '"' | 'ansi';

type DecodeProgress = {
  readonly index: number;
  readonly quote: Quote;
  readonly output: LiteralOutput;
  readonly bytes: Stack<EncodedByte> | null;
};

/** 復号したUTF-16の各単位に、その単位を生成した元の範囲を付ける。 */
function appendDecoded(output: LiteralOutput, text: string, source: SourceSpan): LiteralOutput {
  const spans =
    text.length === 1
      ? pushStack({ ...source }, output.spans)
      : numberRange(0, text.length).reduce(
          (spans) => pushStack({ ...source }, spans),
          output.spans,
        );

  return { text: output.text + text, contentEnd: source.end, spans };
}

function emit(progress: DecodeProgress, text: string, source: SourceSpan): DecodeProgress {
  return { ...progress, output: appendDecoded(progress.output, text, source) };
}

function flushBytes(progress: DecodeProgress): DecodeProgress | null {
  if (!progress.bytes) {
    return progress;
  }

  try {
    const bytes = Array.from(stackValues(progress.bytes)).toReversed();
    const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(
      Uint8Array.from(bytes.map((byte) => byte.value)),
    );
    const decoded = [...text].reduce(
      (previous, char) => {
        const length = Buffer.byteLength(char, 'utf8');
        const first = bytes[previous.offset];
        const last = bytes[previous.offset + length - 1];

        return {
          offset: previous.offset + length,
          output: appendDecoded(previous.output, char, { start: first.start, end: last.end }),
        };
      },
      { offset: 0, output: progress.output },
    );

    return { ...progress, output: decoded.output, bytes: null };
  } catch {
    return null;
  }
}

function finishLiteral(
  progress: DecodeProgress,
  allowUnterminated: boolean,
): DecodedLiteral | null {
  if (progress.quote && !allowUnterminated) {
    return null;
  }

  const flushed = flushBytes(progress);

  if (!flushed || flushed.output.text.includes('\0') || !flushed.output.text.isWellFormed()) {
    return null;
  }

  return {
    text: flushed.output.text,
    end: flushed.output.contentEnd,
    spans: Array.from(stackValues(flushed.output.spans)).toReversed(),
    ...(progress.quote ? { unterminated: true } : {}),
  };
}

function readAnsiLiteralEscape(raw: string, state: DecodeProgress): DecodeProgress | null {
  const { index } = state;
  const escaped = ansiEscape(raw, index);

  if (!escaped.valid) {
    return null;
  }

  if (escaped.byte) {
    return {
      ...state,
      index: escaped.end,
      bytes: pushStack(
        { value: escaped.value.charCodeAt(0), start: index, end: escaped.end },
        state.bytes,
      ),
    };
  }

  const current = flushBytes(state);

  return current
    ? { ...emit(current, escaped.value, { start: index, end: escaped.end }), index: escaped.end }
    : null;
}

function readLiteralBackslash(raw: string, current: DecodeProgress): DecodeProgress | null {
  const { index, quote } = current;
  const char = raw[index];
  const next = raw[index + 1];

  if (next === undefined) {
    return null;
  }

  if (!quote || doubleEscape(next)) {
    if (next === '\n') {
      return { ...current, index: index + 2 };
    }

    if (next === '\r' && raw[index + 2] === '\n') {
      return { ...current, index: index + 3 };
    }

    return { ...emit(current, next, { start: index, end: index + 2 }), index: index + 2 };
  }

  return { ...emit(current, char, { start: index, end: index + 1 }), index: index + 1 };
}

function readLiteralCharacter(raw: string, state: DecodeProgress): DecodeProgress | null {
  const { index, quote } = state;
  const char = raw[index];

  if (!quote && char === '$' && raw[index + 1] === "'") {
    const current = flushBytes(state);

    return current
      ? {
          ...current,
          index: index + 2,
          quote: 'ansi',
          output: { ...current.output, contentEnd: index + 2 },
        }
      : null;
  }

  if (quote === 'ansi' && char === '\\') {
    return readAnsiLiteralEscape(raw, state);
  }

  const current = flushBytes(state);

  if (!current) {
    return null;
  }

  if (char === '\\' && quote !== "'") {
    return readLiteralBackslash(raw, current);
  }

  if (quote && char === (quote === 'ansi' ? "'" : quote)) {
    return {
      ...current,
      index: index + 1,
      quote: '',
      output: { ...current.output, contentEnd: index },
    };
  }

  if (!quote && (char === "'" || char === '"')) {
    return {
      ...current,
      index: index + 1,
      quote: char,
      output: { ...current.output, contentEnd: index + 1 },
    };
  }

  return { ...emit(current, char, { start: index, end: index + 1 }), index: index + 1 };
}

/** UTF-16の各単位に対応する物理的な範囲を保ち、静的なシェルの引用を取り除く。 */
export function decodeLiteral(word: WordNode, allowUnterminated = false): DecodedLiteral | null {
  if (word.parts.some((part) => part.kind !== 'stringLiteral')) {
    return null;
  }

  const raw = word.raw;
  const initial: DecodeProgress = {
    index: 0,
    quote: '',
    output: { text: '', contentEnd: 0, spans: null },
    bytes: null,
  };

  return loop<DecodeProgress, DecodedLiteral | null>(initial, (progress) => {
    if (progress.index >= raw.length) {
      return done(finishLiteral(progress, allowUnterminated));
    }

    const next = readLiteralCharacter(raw, progress);

    return next ? again(next) : done(null);
  });
}

/** 元ソースとの位置対応を保ちながら、復号済みの名前付き引数から接頭辞を取り除く。 */
export function literalValue(source: DecodedLiteral, prefix: number): DecodedLiteral {
  return { ...source, text: source.text.slice(prefix), spans: source.spans.slice(prefix) };
}
