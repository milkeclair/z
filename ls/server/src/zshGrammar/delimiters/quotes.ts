import { again } from '../../util/loop';
import { arithmeticOpeningEnd } from '../continuation/arithmeticOpeningEnd';
import type { ActiveProgress, DelimiterStep } from './progress';
import { close, move, open } from './progress';

const backtick = '`';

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
    const arithmeticEnd = arithmeticOpeningEnd(text, index + 1);

    return again(
      arithmeticEnd === null
        ? open(progress, { kind: 'paren', width: 2 })
        : open(progress, { kind: 'arithmetic', width: arithmeticEnd - index }),
    );
  }

  if (char === '$' && next === '{') {
    return again(open(progress, { kind: 'brace', width: 2 }));
  }

  return null;
}

/** プロセス置換は算術式やパターンの括弧と区別する。 */
function startsProcessSubstitution(text: string, progress: ActiveProgress): boolean {
  const { index } = progress;
  const { kind } = progress.frames.value;

  if (text[index + 1] !== '(' || kind === 'arithmetic' || kind === 'patternParen') {
    return false;
  }

  const char = text[index];

  return (
    char === '<' ||
    char === '>' ||
    (char === '=' && (index === 0 || ' =\t\r\n('.includes(text[index - 1])))
  );
}

function readNestedRegion(text: string, progress: ActiveProgress): DelimiterStep | null {
  const { index } = progress;
  const frame = progress.frames.value;
  const char = text[index];

  if (frame.kind === 'double') {
    return again(
      char === backtick
        ? open(progress, { kind: 'backtick', width: 1 })
        : move(progress, index + 1),
    );
  }

  if (startsProcessSubstitution(text, progress)) {
    return again(open(progress, { kind: 'paren', width: 2 }));
  }

  if (char === '$' && text[index + 1] === "'") {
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

export function readQuotedRegion(text: string, progress: ActiveProgress): DelimiterStep | null {
  return (
    readQuoteBoundary(text, progress) ??
    readSubstitutionStart(text, progress) ??
    readNestedRegion(text, progress)
  );
}
