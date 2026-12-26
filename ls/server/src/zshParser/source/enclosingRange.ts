import { laterPosition } from './laterPosition';
import type { SourceRange } from './location';

export function enclosingRange(
  range: SourceRange,
  children: readonly {
    readonly range: SourceRange;
  }[],
): SourceRange {
  const end = children.reduce(
    (previous, child) => laterPosition(previous, child.range.end),
    range.end,
  );

  return { start: range.start, end };
}
