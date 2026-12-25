import { numberRange } from '../util/collections';
import type { LoopStep } from '../util/loop';
import { again, done, loop } from '../util/loop';
import { pushStack, type Stack } from '../util/stack';
import { doubleEscape } from './doubleEscape';
import { hereDocEnd, removeHereDocQuotes } from './hereDocument';
import type { HereDocDelimiter } from './hereDocumentTypes';

export type DelimiterKind =
  | 'single'
  | 'dollarSingle'
  | 'double'
  | 'backtick'
  | 'paren'
  | 'arrayParen'
  | 'patternParen'
  | 'brace'
  | 'arithmetic'
  | 'condition';

type CasePhase = 'header' | 'pattern' | 'body';

type Frame = {
  readonly kind: DelimiterKind;
  readonly cases: readonly CasePhase[];
  readonly commandStart: boolean;
  readonly hereDocs?: readonly HereDocDelimiter[];
};

type ActiveProgress = {
  readonly index: number;
  readonly frames: Stack<Frame>;
};

type Progress = ActiveProgress | { readonly index: number; readonly frames: null };

type DelimiterMode = 'shell' | 'hereDocWord';

type ScanInput = {
  readonly text: string;
  readonly mode: DelimiterMode;
};

type DelimiterStep = LoopStep<Progress, number | null>;

const backtick = String.fromCharCode(96);

function frameOf(kind: DelimiterKind): Frame {
  return { kind, cases: [], commandStart: true };
}

function move(progress: ActiveProgress, index: number): ActiveProgress {
  return { ...progress, index };
}

function open(
  progress: ActiveProgress,
  opening: { readonly kind: DelimiterKind; readonly width: number },
): ActiveProgress {
  return {
    index: progress.index + opening.width,
    frames: pushStack(frameOf(opening.kind), progress.frames),
  };
}

function close(progress: ActiveProgress, width: number): Progress {
  const index = progress.index + width;
  const frames = progress.frames.next;
  return frames ? { index, frames } : { index, frames: null };
}

function replace(
  progress: ActiveProgress,
  update: { readonly frame: Frame; readonly index: number },
): ActiveProgress {
  return { index: update.index, frames: pushStack(update.frame, progress.frames.next) };
}

function pendingHereDocEnd(
  text: string,
  start: number,
  requests: readonly HereDocDelimiter[],
): number | null {
  return loop<
    {
      readonly index: number;
      readonly offset: number;
    },
    number | null
  >({ index: 0, offset: start }, (state) => {
    const request = requests[state.index];

    if (!request) {
      return done(state.offset);
    }

    const ending = hereDocEnd(text, state.offset, request);

    return ending ? again({ index: state.index + 1, offset: ending.end }) : done(null);
  });
}

function nextCases(frame: Frame, word: string): readonly CasePhase[] {
  const phase = frame.cases.at(-1);

  if (
    (frame.kind === 'paren' || frame.kind === 'backtick') &&
    word === 'case' &&
    frame.commandStart
  ) {
    return [...frame.cases, 'header'];
  }

  if (word === 'in' && phase === 'header') {
    return [...frame.cases.slice(0, -1), 'pattern'];
  }

  if (word === 'esac' && frame.cases.length > 0 && (frame.commandStart || phase === 'pattern')) {
    return frame.cases.slice(0, -1);
  }

  return frame.cases;
}

function readQuoteBoundary(text: string, progress: ActiveProgress): DelimiterStep | null {
  const { index } = progress;
  const frame = progress.frames.value;
  const char = text[index];

  if (frame.kind === 'single' || frame.kind === 'dollarSingle') {
    if (char === '\\' && frame.kind === 'dollarSingle') {
      return again(move(progress, index + 2));
    }

    return again(char === "'" ? close(progress, 1) : move(progress, index + 1));
  }

  if (char === '\\') {
    return again(move(progress, index + 2));
  }

  if (
    (frame.kind === 'double' && char === '"') ||
    (frame.kind === 'backtick' && char === backtick)
  ) {
    return again(close(progress, 1));
  }

  return null;
}

function readSubstitutionStart(text: string, progress: ActiveProgress): DelimiterStep | null {
  const { index } = progress;
  const char = text[index];
  const next = text[index + 1];

  if (char === '$' && next === '(') {
    return again(
      text[index + 2] === '('
        ? open(progress, { kind: 'arithmetic', width: 3 })
        : open(progress, { kind: 'paren', width: 2 }),
    );
  }

  if (char === '$' && next === '{') {
    return again(open(progress, { kind: 'brace', width: 2 }));
  }

  return null;
}

function readNestedRegion(text: string, progress: ActiveProgress): DelimiterStep | null {
  const { index } = progress;
  const frame = progress.frames.value;
  const char = text[index];
  const next = text[index + 1];

  if (frame.kind === 'double') {
    return again(
      char === backtick
        ? open(progress, { kind: 'backtick', width: 1 })
        : move(progress, index + 1),
    );
  }

  if (
    next === '(' &&
    frame.kind !== 'arithmetic' &&
    frame.kind !== 'patternParen' &&
    (char === '<' ||
      char === '>' ||
      (char === '=' && (index === 0 || ' =\t\r\n('.includes(text[index - 1]))))
  ) {
    return again(open(progress, { kind: 'paren', width: 2 }));
  }

  if (char === '$' && next === "'") {
    return again(open(progress, { kind: 'dollarSingle', width: 2 }));
  }

  if (char === "'") {
    return again(open(progress, { kind: 'single', width: 1 }));
  }

  if (char === '"') {
    return again(open(progress, { kind: 'double', width: 1 }));
  }

  if (char === backtick) {
    return again(open(progress, { kind: 'backtick', width: 1 }));
  }

  if (frame.kind === 'brace') {
    if (char === '{') {
      return again(open(progress, { kind: 'brace', width: 1 }));
    }

    return again(char === '}' ? close(progress, 1) : move(progress, index + 1));
  }

  return null;
}

function readHereDocument(input: ScanInput, progress: ActiveProgress): DelimiterStep | null {
  const { text, mode } = input;
  const { index } = progress;
  const frame = progress.frames.value;
  const char = text[index];

  if (
    mode === 'shell' &&
    (frame.kind === 'paren' || frame.kind === 'backtick') &&
    text.startsWith('<<', index) &&
    !text.startsWith('<<<', index)
  ) {
    const header = hereDocHeader(text, index);

    if (header) {
      const request = {
        delimiter: header.delimiter,
        quoted: header.quoted,
        stripTabs: header.stripTabs,
      };

      return again(
        replace(progress, {
          frame: { ...frame, hereDocs: [...(frame.hereDocs ?? []), request] },
          index: header.end,
        }),
      );
    }
  }

  if (char === '\n' && frame.hereDocs?.length) {
    const ending = pendingHereDocEnd(text, index + 1, frame.hereDocs);

    return ending === null
      ? done(null)
      : again(
          replace(progress, {
            frame: { ...frame, hereDocs: [], commandStart: true },
            index: ending,
          }),
        );
  }

  return null;
}

function readConditionOrArithmetic(text: string, progress: ActiveProgress): DelimiterStep | null {
  const { index } = progress;
  const frame = progress.frames.value;

  if (frame.kind === 'condition' && text.startsWith(']]', index)) {
    return again(close(progress, 2));
  }

  if (frame.kind === 'arithmetic' && text.startsWith('))', index)) {
    return again(close(progress, 2));
  }

  if (frame.kind !== 'condition' && text.startsWith('[[', index)) {
    return again(open(progress, { kind: 'condition', width: 2 }));
  }

  if (
    text.startsWith('((', index) &&
    frame.kind !== 'arithmetic' &&
    frame.kind !== 'patternParen' &&
    frame.kind !== 'arrayParen'
  ) {
    return again(open(progress, { kind: 'arithmetic', width: 2 }));
  }

  return null;
}

function readParenthesis(text: string, progress: ActiveProgress): DelimiterStep | null {
  const { index } = progress;
  const frame = progress.frames.value;
  const char = text[index];

  const phase = frame.cases.at(-1);

  if (char === '(' && phase !== 'pattern') {
    const nested =
      frame.kind === 'condition' ||
      frame.kind === 'arithmetic' ||
      frame.kind === 'arrayParen' ||
      frame.kind === 'patternParen'
        ? 'patternParen'
        : 'paren';

    return again(open(progress, { kind: nested, width: 1 }));
  }

  if (char === ')') {
    return again(
      phase === 'pattern'
        ? replace(progress, {
            frame: { ...frame, cases: [...frame.cases.slice(0, -1), 'body'], commandStart: true },
            index: index + 1,
          })
        : close(progress, 1),
    );
  }

  return null;
}

function readShellSeparator(text: string, progress: ActiveProgress): DelimiterStep | null {
  const { index } = progress;
  const frame = progress.frames.value;
  const char = text[index];

  const phase = frame.cases.at(-1);

  if (
    char === '#' &&
    (frame.kind === 'paren' || frame.kind === 'backtick' || frame.kind === 'arrayParen') &&
    (index === 0 || ' \t\r\n;|&('.includes(text[index - 1]))
  ) {
    const newline = text.indexOf('\n', index);

    return again(move(progress, newline < 0 ? text.length : newline));
  }

  if (
    phase === 'body' &&
    (text.startsWith(';;', index) || text.startsWith(';&', index) || text.startsWith(';|', index))
  ) {
    return again(
      replace(progress, {
        frame: { ...frame, cases: [...frame.cases.slice(0, -1), 'pattern'], commandStart: true },
        index: index + 2,
      }),
    );
  }

  if (';\n|&'.includes(char)) {
    return again(replace(progress, { frame: { ...frame, commandStart: true }, index: index + 1 }));
  }

  if (' \t\r'.includes(char)) {
    return again(move(progress, index + 1));
  }

  return null;
}

function readShellWord(text: string, progress: ActiveProgress): DelimiterStep {
  const { index } = progress;
  const frame = progress.frames.value;

  const end =
    numberRange(index, text.length).find(
      (offset) => ' \t\r\n;|&(){}\\"\'$'.includes(text[offset]) || text[offset] === backtick,
    ) ?? text.length;

  if (end === index) {
    return again(move(progress, index + 1));
  }

  const word = text.slice(index, end);

  return again(
    replace(progress, {
      frame: {
        ...frame,
        cases: nextCases(frame, word),
        commandStart: ['if', 'while', 'until', 'then', 'do', 'else', 'elif', '!'].includes(word),
      },
      index: end,
    }),
  );
}

function readDelimiterStep(input: ScanInput, progress: Progress): DelimiterStep {
  const { text } = input;

  if (!progress.frames) {
    return done(Math.min(progress.index, text.length));
  }

  if (progress.index >= text.length) {
    return done(null);
  }

  return (
    readQuoteBoundary(text, progress) ??
    readSubstitutionStart(text, progress) ??
    readNestedRegion(text, progress) ??
    readHereDocument(input, progress) ??
    readConditionOrArithmetic(text, progress) ??
    readParenthesis(text, progress) ??
    readShellSeparator(text, progress) ??
    readShellWord(text, progress)
  );
}

/** 対応する区切りまで字句領域を読み、終端の直後の位置を返す。EOFならnullを返す。 */
export function delimitedEnd(
  text: string,
  start: number,
  kind: DelimiterKind,
  mode: DelimiterMode = 'shell',
): number | null {
  const width = kind === 'arithmetic' || kind === 'condition' || kind === 'dollarSingle' ? 2 : 1;
  const input = { text, mode };

  return loop<Progress, number | null>(
    { index: start + width, frames: pushStack(frameOf(kind)) },
    (progress) => readDelimiterStep(input, progress),
  );
}

export function hereDocDelimiter(
  raw: string,
  stripTabs = false,
): {
  readonly delimiter: string;
  readonly quoted: boolean;
} {
  return removeHereDocQuotes(raw, stripTabs, (start) =>
    delimitedEnd(raw, start + 1, 'paren', 'hereDocWord'),
  );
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

function headerWordEnd(text: string, start: number): number | null {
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
      const end = delimitedEnd(
        text,
        index + 1,
        text[index + 1] === '(' ? 'paren' : 'brace',
        'hereDocWord',
      );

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
export function hereDocHeader(
  text: string,
  start: number,
): (HereDocDelimiter & { readonly end: number }) | null {
  const stripTabs = text[start + 2] === '-';
  const first = skipHeaderWhitespace(text, start + (stripTabs ? 3 : 2));

  if (text[first] === '#') {
    return null;
  }

  const end = headerWordEnd(text, first);

  return end === null || end === first
    ? null
    : { ...hereDocDelimiter(text.slice(first, end), stripTabs), stripTabs, end };
}
