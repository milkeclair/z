import { lowerBound } from '../../util/search';
import type { AstNode, FileNode, ListNode } from '../ast';
import type { ChildCursor } from './childCursor';
import { syntaxChildCursor } from './children';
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

  const maximumEnds: number[] = [];

  for (const [index, item] of list.items.entries()) {
    if (index > 0 && list.items[index - 1].range.start.offset > item.range.start.offset) {
      return null;
    }

    maximumEnds.push(
      Math.max(maximumEnds.at(-1) ?? list.range.start.offset, item.range.end.offset),
    );
  }

  return { list, maximumEnds };
}

function indexedLists(file: FileNode): PositionIndex {
  const extents: ListExtent[] = [];

  foldAst(file, {
    initial: extents,
    reduce: (previous, { node }) => {
      if (node.range.end.offset - node.range.start.offset < MinimumIndexedSpan) {
        return { accumulator: previous, control: 'skip' };
      }

      if (node.kind === 'list') {
        const extent = listExtent(node);

        if (extent) {
          previous.push(extent);
        }
      }

      return { accumulator: previous };
    },
  });

  const index = new Map<ListNode, readonly number[]>();

  for (const extent of extents.reverse()) {
    index.set(extent.list, extent.maximumEnds);
  }

  return index;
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
