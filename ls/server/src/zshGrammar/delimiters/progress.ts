import { again, done, type LoopStep, loop } from '../../util/loop';
import { pushStack, type Stack } from '../../util/stack';
import { arithmeticOpeningEnd } from '../continuation/arithmeticOpeningEnd';
import type { HereDocDelimiter } from '../hereDocument/contracts';
import { readHereDocument } from './hereDoc';
import { readQuotedRegion } from './quotes';
import { readShellSyntax } from './shell';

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

export type ShellContext = {
  readonly cases: Stack<CasePhase> | null;
  readonly atCommandStart: boolean;
  readonly hereDocs: Stack<HereDocDelimiter> | null;
};

type Frame =
  | { readonly kind: 'paren' | 'backtick'; readonly shell: ShellContext }
  | { readonly kind: Exclude<DelimiterKind, 'paren' | 'backtick'> };

export type ActiveProgress = {
  readonly index: number;
  readonly frames: Stack<Frame>;
};

type Progress = ActiveProgress | { readonly index: number; readonly frames: null };

export type ScanInput = {
  readonly text: string;
  readonly readHeader?: (start: number) => (HereDocDelimiter & { readonly end: number }) | null;
};

export type DelimiterStep =
  | { readonly action: 'open'; readonly kind: DelimiterKind; readonly width: number }
  | { readonly action: 'close'; readonly width: number }
  | { readonly action: 'move'; readonly index: number }
  | { readonly action: 'replace'; readonly frame: Frame; readonly index: number }
  | { readonly action: 'incomplete' };

function frameOf(kind: DelimiterKind): Frame {
  return kind === 'paren' || kind === 'backtick'
    ? { kind, shell: { cases: null, atCommandStart: true, hereDocs: null } }
    : { kind };
}

/** 各readerは必要な遷移だけを返し、フレームの共有と走査の停止はここで決める。 */
function readDelimiterStep(
  input: ScanInput,
  progress: Progress,
): LoopStep<Progress, number | null> {
  const { text } = input;
  const { index } = progress;

  if (!progress.frames) {
    return done(Math.min(index, text.length));
  }

  if (index >= text.length) {
    return done(null);
  }

  const step =
    readQuotedRegion(text, progress) ??
    readHereDocument(input, progress) ??
    readShellSyntax(text, progress);

  switch (step.action) {
    case 'incomplete':
      return done(null);
    case 'open':
      return again({
        index: index + step.width,
        frames: pushStack(frameOf(step.kind), progress.frames),
      });
    case 'close':
      return again({ index: index + step.width, frames: progress.frames.next });
    case 'replace':
      return again({ index: step.index, frames: pushStack(step.frame, progress.frames.next) });
    case 'move':
      return again({ index: step.index, frames: progress.frames });
  }
}

export function scanRegion(
  input: ScanInput,
  { start, kind }: { readonly start: number; readonly kind: DelimiterKind },
): number | null {
  const width = kind === 'arithmetic' || kind === 'condition' || kind === 'dollarSingle' ? 2 : 1;
  const index =
    kind === 'arithmetic'
      ? (arithmeticOpeningEnd(input.text, start) ?? start + width)
      : start + width;

  return loop<Progress, number | null>({ index, frames: pushStack(frameOf(kind)) }, (progress) =>
    readDelimiterStep(input, progress),
  );
}
