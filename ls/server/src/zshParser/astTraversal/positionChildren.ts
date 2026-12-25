import { lowerBound } from '../../util/search';
import { pushStack, type Stack, stackValues } from '../../util/stack';
import type { AstNode, FileNode, ListNode } from '../ast';
import { type ChildCursor, syntaxChildCursor } from './children';
import { foldAst } from './fold';

type ListExtent = {
  readonly list: ListNode;
  readonly maximumEnds: readonly number[];
};

type PositionIndex = ReadonlyMap<ListNode, readonly number[]>;

const MinimumIndexedItems = 32;
const MinimumIndexedSpan = 128;

function listExtent(list: ListNode): ListExtent | null {
  if (list.items.length < MinimumIndexedItems) {
    return null;
  }

  if (
    !list.items.every(
      (item, index) =>
        index === 0 || list.items[index - 1].range.start.offset <= item.range.start.offset,
    )
  ) {
    return null;
  }

  const initial: {
    readonly maximum: number;
    readonly ends: Stack<number> | null;
  } = { maximum: list.range.start.offset, ends: null };
  const extent = list.items.reduce<typeof initial>((previous, item) => {
    const maximum = Math.max(previous.maximum, item.range.end.offset);

    return { maximum, ends: pushStack(maximum, previous.ends) };
  }, initial);

  return { list, maximumEnds: Array.from(stackValues(extent.ends)).toReversed() };
}

function indexedLists(file: FileNode): PositionIndex {
  const extents = foldAst<Stack<ListExtent> | null>(file, {
    initial: null,
    reduce: (previous, { node }) => {
      if (node.range.end.offset - node.range.start.offset < MinimumIndexedSpan) {
        return { accumulator: previous, control: 'skip' };
      }

      const extent = node.kind === 'list' ? listExtent(node) : null;

      return { accumulator: extent ? pushStack(extent, previous) : previous };
    },
  });

  return new Map(Array.from(stackValues(extents), (extent) => [extent.list, extent.maximumEnds]));
}

function candidateCursor(
  window: { readonly list: ListNode; readonly end: number },
  index: number,
): ChildCursor | null {
  const item = window.list.items[index];

  return index < window.end && item
    ? { node: item, tail: () => candidateCursor(window, index + 1) }
    : null;
}

function indexedCandidates(extent: ListExtent, offset: number): ChildCursor | null {
  const { list, maximumEnds } = extent;
  const first = lowerBound(maximumEnds.length, (index) => maximumEnds[index] <= offset);
  const end = lowerBound(
    list.items.length,
    (index) => list.items[index].range.start.offset <= offset,
  );

  return candidateCursor({ list, end }, first);
}

function childrenAt({
  index,
  node,
  offset,
}: {
  readonly index: PositionIndex;
  readonly node: AstNode;
  readonly offset: number;
}): ChildCursor | null {
  if (node.kind !== 'list') {
    return syntaxChildCursor(node);
  }

  const maximumEnds = index.get(node);

  return maximumEnds
    ? indexedCandidates({ list: node, maximumEnds }, offset)
    : syntaxChildCursor(node);
}

/** 幅の広いリストのみ索引化し、here-document等で範囲が重なる子も候補に残す。 */
export const PositionChildren = {
  index: indexedLists,
  at: childrenAt,
};
