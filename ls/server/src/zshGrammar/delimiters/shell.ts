import { numberRange } from '../../util/collections';
import { again } from '../../util/loop';
import type { ActiveProgress, DelimiterStep, ShellContext } from './progress';
import { close, move, open, replace } from './progress';

type CasePhase = ShellContext['cases'][number];

const backtick = String.fromCharCode(96);

function nextCases(shell: ShellContext, word: string): readonly CasePhase[] {
  const phase = shell.cases.at(-1);

  if (word === 'case' && shell.atCommandStart) {
    return [...shell.cases, 'header'];
  }

  if (word === 'in' && phase === 'header') {
    return [...shell.cases.slice(0, -1), 'pattern'];
  }

  if (word === 'esac' && shell.cases.length > 0 && (shell.atCommandStart || phase === 'pattern')) {
    return shell.cases.slice(0, -1);
  }

  return shell.cases;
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

  const phase = 'shell' in frame ? frame.shell.cases.at(-1) : undefined;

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
      'shell' in frame && phase === 'pattern'
        ? replace(progress, {
            frame: {
              ...frame,
              shell: {
                ...frame.shell,
                cases: [...frame.shell.cases.slice(0, -1), 'body'],
                atCommandStart: true,
              },
            },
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

  const phase = 'shell' in frame ? frame.shell.cases.at(-1) : undefined;

  if (
    char === '#' &&
    (frame.kind === 'paren' || frame.kind === 'backtick' || frame.kind === 'arrayParen') &&
    (index === 0 || ' \t\r\n;|&('.includes(text[index - 1]))
  ) {
    const newline = text.indexOf('\n', index);

    return again(move(progress, newline < 0 ? text.length : newline));
  }

  if (
    'shell' in frame &&
    phase === 'body' &&
    (text.startsWith(';;', index) || text.startsWith(';&', index) || text.startsWith(';|', index))
  ) {
    return again(
      replace(progress, {
        frame: {
          ...frame,
          shell: {
            ...frame.shell,
            cases: [...frame.shell.cases.slice(0, -1), 'pattern'],
            atCommandStart: true,
          },
        },
        index: index + 2,
      }),
    );
  }

  if (';\n|&'.includes(char)) {
    return again(
      'shell' in frame
        ? replace(progress, {
            frame: { ...frame, shell: { ...frame.shell, atCommandStart: true } },
            index: index + 1,
          })
        : move(progress, index + 1),
    );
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

  if (!('shell' in frame)) {
    return again(move(progress, end));
  }

  const word = text.slice(index, end);

  return again(
    replace(progress, {
      frame: {
        ...frame,
        shell: {
          ...frame.shell,
          cases: nextCases(frame.shell, word),
          atCommandStart: ['if', 'while', 'until', 'then', 'do', 'else', 'elif', '!'].includes(
            word,
          ),
        },
      },
      index: end,
    }),
  );
}

export function readShellSyntax(text: string, progress: ActiveProgress): DelimiterStep {
  return (
    readConditionOrArithmetic(text, progress) ??
    readParenthesis(text, progress) ??
    readShellSeparator(text, progress) ??
    readShellWord(text, progress)
  );
}
