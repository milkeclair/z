import type { LoopStep } from '../../util/loop';
import { pushStack, type Stack } from '../../util/stack';
import type { HereDocDelimiter } from '../hereDocumentTypes';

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

export type Frame =
  | { readonly kind: 'paren' | 'backtick'; readonly shell: ShellContext }
  | { readonly kind: Exclude<DelimiterKind, 'paren' | 'backtick'> };

export type ActiveProgress = {
  readonly index: number;
  readonly frames: Stack<Frame>;
};

export type Progress = ActiveProgress | { readonly index: number; readonly frames: null };

export type ScanInput = {
  readonly text: string;
  readonly readHeader?: (start: number) => (HereDocDelimiter & { readonly end: number }) | null;
};

export type DelimiterStep = LoopStep<Progress, number | null>;

export function frameOf(kind: DelimiterKind): Frame {
  return kind === 'paren' || kind === 'backtick'
    ? { kind, shell: { cases: null, atCommandStart: true, hereDocs: null } }
    : { kind };
}

export function move(progress: ActiveProgress, index: number): ActiveProgress {
  return { ...progress, index };
}

export function open(
  progress: ActiveProgress,
  opening: { readonly kind: DelimiterKind; readonly width: number },
): ActiveProgress {
  return {
    index: progress.index + opening.width,
    frames: pushStack(frameOf(opening.kind), progress.frames),
  };
}

export function close(progress: ActiveProgress, width: number): Progress {
  const index = progress.index + width;
  const frames = progress.frames.next;
  return frames ? { index, frames } : { index, frames: null };
}

export function replace(
  progress: ActiveProgress,
  update: { readonly frame: Frame; readonly index: number },
): ActiveProgress {
  return { index: update.index, frames: pushStack(update.frame, progress.frames.next) };
}
