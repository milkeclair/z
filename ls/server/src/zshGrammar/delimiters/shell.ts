import { numberRange } from '../../util/numberRange';
import { pushStack } from '../../util/stack';
import type { ActiveProgress, DelimiterStep, ShellContext } from './progress';

const backtick = '`';

function nextCases(shell: ShellContext, word: string): ShellContext['cases'] {
  const { cases } = shell;

  if (word === 'case' && shell.atCommandStart) {
    return pushStack('header', cases);
  }

  if (word === 'in' && cases?.value === 'header') {
    return pushStack('pattern', cases.next);
  }

  if (word === 'esac' && cases && (shell.atCommandStart || cases.value === 'pattern')) {
    return cases.next;
  }

  return cases;
}

function readExpressionDelimiter(text: string, progress: ActiveProgress): DelimiterStep | null {
  const { index } = progress;
  const frame = progress.frames.value;

  if (frame.kind === 'condition' && text.startsWith(']]', index)) {
    return { action: 'close', width: 2 };
  }

  if (frame.kind === 'arithmetic' && text.startsWith('))', index)) {
    return { action: 'close', width: 2 };
  }

  if (frame.kind !== 'condition' && text.startsWith('[[', index)) {
    return { action: 'open', kind: 'condition', width: 2 };
  }

  if (
    text.startsWith('((', index) &&
    frame.kind !== 'arithmetic' &&
    frame.kind !== 'patternParen' &&
    frame.kind !== 'arrayParen'
  ) {
    return { action: 'open', kind: 'arithmetic', width: 2 };
  }

  return null;
}

function readParenthesis(text: string, progress: ActiveProgress): DelimiterStep | null {
  const { index } = progress;
  const frame = progress.frames.value;
  const char = text[index];

  const phase = 'shell' in frame ? frame.shell.cases?.value : undefined;

  if (char === '(' && phase !== 'pattern') {
    const nested =
      frame.kind === 'condition' ||
      frame.kind === 'arithmetic' ||
      frame.kind === 'arrayParen' ||
      frame.kind === 'patternParen'
        ? 'patternParen'
        : 'paren';

    return { action: 'open', kind: nested, width: 1 };
  }

  if (char === ')') {
    return 'shell' in frame && phase === 'pattern'
      ? {
          action: 'replace',
          frame: {
            ...frame,
            shell: {
              ...frame.shell,
              cases: pushStack('body', frame.shell.cases?.next ?? null),
              atCommandStart: true,
            },
          },
          index: index + 1,
        }
      : { action: 'close', width: 1 };
  }

  return null;
}

function readShellSeparator(text: string, progress: ActiveProgress): DelimiterStep | null {
  const { index } = progress;
  const frame = progress.frames.value;
  const char = text[index];

  const phase = 'shell' in frame ? frame.shell.cases?.value : undefined;

  if (
    char === '#' &&
    (frame.kind === 'paren' || frame.kind === 'backtick' || frame.kind === 'arrayParen') &&
    (index === 0 || ' \t\r\n;|&('.includes(text[index - 1]))
  ) {
    const newline = text.indexOf('\n', index);

    return { action: 'move', index: newline < 0 ? text.length : newline };
  }

  if (
    'shell' in frame &&
    phase === 'body' &&
    (text.startsWith(';;', index) || text.startsWith(';&', index) || text.startsWith(';|', index))
  ) {
    return {
      action: 'replace',
      frame: {
        ...frame,
        shell: {
          ...frame.shell,
          cases: pushStack('pattern', frame.shell.cases?.next ?? null),
          atCommandStart: true,
        },
      },
      index: index + 2,
    };
  }

  if (';\n|&'.includes(char)) {
    return 'shell' in frame
      ? {
          action: 'replace',
          frame: { ...frame, shell: { ...frame.shell, atCommandStart: true } },
          index: index + 1,
        }
      : { action: 'move', index: index + 1 };
  }

  if (' \t\r'.includes(char)) {
    return { action: 'move', index: index + 1 };
  }

  return null;
}

function readShellWord(text: string, progress: ActiveProgress): DelimiterStep {
  const { index } = progress;
  const frame = progress.frames.value;

  const end =
    numberRange({ start: index, end: text.length }).find(
      (offset) => ' \t\r\n;|&(){}\\"\'$'.includes(text[offset]) || text[offset] === backtick,
    ) ?? text.length;

  if (end === index) {
    return { action: 'move', index: index + 1 };
  }

  if (!('shell' in frame)) {
    return { action: 'move', index: end };
  }

  const word = text.slice(index, end);

  return {
    action: 'replace',
    frame: {
      ...frame,
      shell: {
        ...frame.shell,
        cases: nextCases(frame.shell, word),
        atCommandStart: ['if', 'while', 'until', 'then', 'do', 'else', 'elif', '!'].includes(word),
      },
    },
    index: end,
  };
}

export function readShellSyntax(text: string, progress: ActiveProgress): DelimiterStep {
  return (
    readExpressionDelimiter(text, progress) ??
    readParenthesis(text, progress) ??
    readShellSeparator(text, progress) ??
    readShellWord(text, progress)
  );
}
