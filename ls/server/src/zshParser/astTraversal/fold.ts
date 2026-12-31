import { again, done, loop } from '../../util/loop';
import { pushStack, type Stack } from '../../util/stack';
import type { AstNode } from '../ast';
import type { ChildCursor } from './childCursor';
import { childrenOf } from './children';

type WalkControl = 'skip' | 'stop';

type WalkOptions = {
  readonly includeRelated?: boolean;
};

export type NodeVisit = {
  readonly node: AstNode;
  readonly depth: number;
};

type Siblings = {
  readonly tail: () => ChildCursor | null;
  readonly depth: number;
};

type Frontier = {
  readonly visit: NodeVisit;
  readonly siblings: Stack<Siblings> | null;
};

type FoldStep<Accumulator> = {
  readonly accumulator: Accumulator;
  readonly control?: WalkControl;
};

type FoldReducer<Accumulator> = (
  accumulator: Accumulator,
  visit: NodeVisit,
) => FoldStep<Accumulator>;

type FoldOperation<Accumulator> = {
  readonly initial: Accumulator;
  readonly reduce: FoldReducer<Accumulator>;
};

type FoldPlan<Accumulator> = FoldOperation<Accumulator> & WalkOptions;

type FoldProgress<Accumulator> = {
  readonly accumulator: Accumulator;
  readonly frontier: Frontier | null;
};

/** 所有辺の走査方法と、初期値及び各ノードでの集約操作を区別する。 */
export function foldAst<Accumulator>(
  root: AstNode,
  { includeRelated, ...operation }: FoldPlan<Accumulator>,
): Accumulator {
  if (!includeRelated) {
    return foldNodes({ root, operation, childCursor: (node) => childrenOf(node, 'syntax') });
  }

  // 訪問済みの参照はこの走査だけで使う。ASTにも集約値にも公開しない。
  // 所有辺以外の共有参照をたどる場合だけ、ノードの同一性を記録する。
  return foldNodes({
    root,
    operation,
    childCursor: (node) => childrenOf(node, 'related'),
    visited: new Set<AstNode>(),
  });
}

// 子を訪問し終えた時だけ次の兄弟を読み取る。子がない場合は外側の兄弟列へ戻る。
function visitChild({
  child,
  depth,
  siblings,
}: {
  readonly child: ChildCursor;
  readonly depth: number;
  readonly siblings: Stack<Siblings> | null;
}): Frontier {
  return {
    visit: { node: child.node, depth },
    siblings: pushStack({ tail: child.tail, depth }, siblings),
  };
}

function nextSibling(siblings: Stack<Siblings> | null): Frontier | null {
  return loop(siblings, (frame) => {
    if (!frame) {
      return done(null);
    }

    const child = frame.value.tail();

    return child
      ? done(visitChild({ child, depth: frame.value.depth, siblings: frame.next }))
      : again(frame.next);
  });
}

function nextVisit(frontier: Frontier, children: ChildCursor | null): Frontier | null {
  return children
    ? visitChild({
        child: children,
        depth: frontier.visit.depth + 1,
        siblings: frontier.siblings,
      })
    : nextSibling(frontier.siblings);
}

function foldNodes<Accumulator>({
  root,
  operation,
  childCursor,
  visited,
}: {
  readonly root: AstNode;
  readonly operation: FoldOperation<Accumulator>;
  readonly childCursor: (node: AstNode) => ChildCursor | null;
  readonly visited?: Set<AstNode>;
}): Accumulator {
  const initial: FoldProgress<Accumulator> = {
    accumulator: operation.initial,
    frontier: { visit: { node: root, depth: 0 }, siblings: null },
  };

  return loop(initial, (current) => {
    const frontier = current.frontier;

    if (!frontier) {
      return done(current.accumulator);
    }

    const { visit } = frontier;

    if (visited?.has(visit.node)) {
      return again({ ...current, frontier: nextSibling(frontier.siblings) });
    }

    const result = operation.reduce(current.accumulator, visit);

    if (result.control === 'stop') {
      return done(result.accumulator);
    }

    visited?.add(visit.node);

    return again({
      accumulator: result.accumulator,
      frontier: nextVisit(frontier, result.control === 'skip' ? null : childCursor(visit.node)),
    });
  });
}
