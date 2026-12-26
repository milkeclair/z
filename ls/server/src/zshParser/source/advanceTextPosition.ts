import { lineBreaks } from './lineBreaks';
import type { SourcePosition } from './location';

/** 文字列の区間を進み、改行の終端だけから新しい位置を構成する。 */
export function advanceTextPosition({
  text,
  position,
  end,
}: {
  readonly text: string;
  readonly position: SourcePosition;
  readonly end: number;
}): SourcePosition {
  const next = {
    offset: end,
    line: position.line,
    character: position.character + end - position.offset,
  };

  const consumed = text.slice(position.offset, end);

  if (!consumed.includes('\r') && !consumed.includes('\n')) {
    return next;
  }

  for (const lineStart of lineBreaks(text, { start: position.offset, end })) {
    next.line += 1;
    next.character = end - lineStart;
  }

  return next;
}
