import type { SourceRange } from './location';

export function enclosingRange(
  range: SourceRange,
  children: readonly {
    readonly range: SourceRange;
  }[],
): SourceRange {
  const end = children.reduce(
    (previous, child) => (child.range.end.offset > previous.offset ? child.range.end : previous),
    range.end,
  );

  return { start: range.start, end };
}
