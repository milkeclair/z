import { again, done, loop } from '../../util/loop';
import type { AstNode } from '../ast';

export type ChildCursor = {
  readonly node: AstNode;
  readonly tail: () => ChildCursor | null;
};

type ChildSource =
  AstNode | readonly AstNode[] | ChildCursor | (() => ChildCursor | null) | null | undefined;

type Sources = {
  readonly children: readonly ChildSource[];
  readonly last: number;
};

type SourcePosition = {
  readonly sources: Sources;
  readonly index: number;
};

function fromArray(nodes: readonly AstNode[], index = 0): ChildCursor | null {
  const node = nodes[index];

  return node ? { node, tail: () => fromArray(nodes, index + 1) } : null;
}

function isNodeArray(source: ChildSource): source is readonly AstNode[] {
  return Array.isArray(source);
}

function fromSource(source: ChildSource): ChildCursor | null {
  if (!source) {
    return null;
  }

  if (typeof source === 'function') {
    return source();
  }

  if (isNodeArray(source)) {
    return fromArray(source);
  }

  if ('tail' in source) {
    return source;
  }

  return { node: source, tail: () => null };
}

function nextSource(sources: Sources, start: number): ChildCursor | null {
  return loop<number, ChildCursor | null>(start, (index) => {
    if (index > sources.last) {
      return done(null);
    }

    const cursor = fromSource(sources.children[index]);

    if (!cursor) {
      return again(index + 1);
    }

    return done(index === sources.last ? cursor : withinSource({ sources, index }, cursor));
  });
}

/** 後続の列が残る場合だけ各子を包み、次の列への遅延読取を維持する。 */
function withinSource(position: SourcePosition, cursor: ChildCursor): ChildCursor {
  return {
    node: cursor.node,
    tail: () => {
      const next = cursor.tail();

      return next ? withinSource(position, next) : nextSource(position.sources, position.index + 1);
    },
  };
}

/** 単一の子、子の配列、既存の列、遅延する列を構文順に一つのカーソルへ構成する。 */
export function childCursor(...children: readonly ChildSource[]): ChildCursor | null {
  if (children.length === 1) {
    return fromSource(children[0]);
  }

  const last = children.findLastIndex(
    (source) =>
      source !== null && source !== undefined && (!isNodeArray(source) || source.length > 0),
  );

  return nextSource({ children, last }, 0);
}
