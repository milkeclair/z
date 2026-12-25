import { done, loop } from '../util/loop';
import { pushStack } from '../util/stack';
import { decodeHereDocDelimiter, readHereDocHeader } from './delimiters/header';
import { readHereDocument } from './delimiters/hereDoc';
import type { DelimiterKind, DelimiterStep, Progress, ScanInput } from './delimiters/progress';
import { frameOf } from './delimiters/progress';
import { readQuotedRegion } from './delimiters/quotes';
import { readShellSyntax } from './delimiters/shell';
import type { HereDocDelimiter } from './hereDocumentTypes';
import { removeWordQuotes } from './wordQuotes';

export type { DelimiterKind } from './delimiters/progress';

function readDelimiterStep(input: ScanInput, progress: Progress): DelimiterStep {
  const { text } = input;

  if (!progress.frames) {
    return done(Math.min(progress.index, text.length));
  }

  if (progress.index >= text.length) {
    return done(null);
  }

  return (
    readQuotedRegion(text, progress) ??
    readHereDocument(input, progress) ??
    readShellSyntax(text, progress)
  );
}

function scanRegion(input: ScanInput, start: number, kind: DelimiterKind): number | null {
  const width = kind === 'arithmetic' || kind === 'condition' || kind === 'dollarSingle' ? 2 : 1;
  return loop<Progress, number | null>(
    { index: start + width, frames: pushStack(frameOf(kind)) },
    (progress) => readDelimiterStep(input, progress),
  );
}

/** ヒアドキュメント終端語に含まれる構文は、新しいヒアドキュメントを開始しない。 */
function headerRegion(text: string, start: number, kind: DelimiterKind): number | null {
  return scanRegion({ text }, start, kind);
}

/** 対応する区切りまで字句領域を読み、終端の直後の位置を返す。EOFならnullを返す。 */
export function delimitedEnd(text: string, start: number, kind: DelimiterKind): number | null {
  return scanRegion({ text, readHeader: (offset) => hereDocHeader(text, offset) }, start, kind);
}

export function hereDocDelimiter(
  raw: string,
  stripTabs = false,
): { readonly delimiter: string; readonly quoted: boolean } {
  return decodeHereDocDelimiter(raw, stripTabs, headerRegion);
}

export function hereDocHeader(
  text: string,
  start: number,
): (HereDocDelimiter & { readonly end: number }) | null {
  return readHereDocHeader(text, start, headerRegion);
}

/** 静的な単語の引用だけを外し、展開そのものは評価しない。 */
export function unquoteWord(raw: string): string {
  return removeWordQuotes(raw, (start) => headerRegion(raw, start + 1, 'paren')).value;
}
