import { numberRange } from '../../util/collections';
import { advancePosition } from './advancePosition';
import type { SourcePosition, SourceRange } from './location';

export function rangeWithinText(
  range: SourceRange,
  text: string,
  startOffset: number,
  endOffset: number,
): SourceRange {
  return {
    start: positionAfterText({
      position: range.start,
      text: text.slice(0, startOffset),
    }),
    end: positionAfterText({
      position: range.start,
      text: text.slice(0, endOffset),
    }),
  };
}

function positionAfterText({
  position,
  text,
}: {
  readonly position: SourcePosition;
  readonly text: string;
}): SourcePosition {
  return numberRange(0, text.length).reduce(
    (current, index) => advancePosition(current, text[index] ?? '', text[index + 1] ?? ''),
    position,
  );
}
