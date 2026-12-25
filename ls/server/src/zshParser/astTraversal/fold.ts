import { again, done, loop } from '../../util/loop';
import { pushStack, type Stack } from '../../util/stack';
import type { AstNode } from '../ast';
import { type ChildCursor, relatedChildCursor, syntaxChildCursor } from './children';

type WalkControl = void | 'skip' | 'stop';

export type WalkOptions = {
  readonly includeRelated?: boolean;
};

type Task =
  | {
      readonly kind: 'node';
      readonly node: AstNode;
      readonly depth: number;
    }
  | {
      readonly kind: 'children';
      readonly cursor: ChildCursor | null;
      readonly depth: number;
    };

type FoldStep<Accumulator> = {
  readonly accumulator: Accumulator;
  readonly control?: WalkControl;
};

type FoldReducer<Accumulator> = (
  accumulator: Accumulator,
  node: AstNode,
  depth: number,
) => FoldStep<Accumulator>;

type FoldOperation<Accumulator> = {
  readonly initial: Accumulator;
  readonly reduce: FoldReducer<Accumulator>;
};

type FoldPlan<Accumulator> = FoldOperation<Accumulator> & WalkOptions;

type FoldProgress<Accumulator> = {
  readonly accumulator: Accumulator;
  readonly tasks: Stack<Task> | null;
};

/** 所有辺の走査方法と、初期値及び各ノードでの集約操作を区別する。 */
export function foldAst<Accumulator>(
  root: AstNode,
  { includeRelated, ...operation }: FoldPlan<Accumulator>,
): Accumulator {
  if (!includeRelated) {
    return foldNodes({ root, operation, childCursor: syntaxChildCursor });
  }

  // 訪問済みの参照はこの走査だけで使う。ASTにも集約値にも公開しない。
  // 所有辺以外の共有参照をたどる場合だけ、ノードの同一性を記録する。
  return foldNodes({
    root,
    operation,
    childCursor: relatedChildCursor,
    visited: new Set<AstNode>(),
  });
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
    tasks: pushStack({ kind: 'node', node: root, depth: 0 }),
  };

  return loop<FoldProgress<Accumulator>, Accumulator>(initial, (current) => {
    const stack = current.tasks;

    if (!stack) {
      return done(current.accumulator);
    }

    const task = stack.value;
    const remaining = stack.next;

    if (task.kind === 'children') {
      const cursor = task.cursor;

      return cursor
        ? again({
            ...current,
            tasks: pushStack<Task>(
              { kind: 'node', node: cursor.node, depth: task.depth },
              pushStack<Task>(
                { kind: 'children', cursor: cursor.tail(), depth: task.depth },
                remaining,
              ),
            ),
          })
        : again({ ...current, tasks: remaining });
    }

    if (visited?.has(task.node)) {
      return again({ ...current, tasks: remaining });
    }

    const result = operation.reduce(current.accumulator, task.node, task.depth);

    if (result.control === 'stop') {
      return done(result.accumulator);
    }

    visited?.add(task.node);

    return again({
      accumulator: result.accumulator,
      tasks:
        result.control === 'skip'
          ? remaining
          : pushStack<Task>(
              {
                kind: 'children',
                cursor: childCursor(task.node),
                depth: task.depth + 1,
              },
              remaining,
            ),
    });
  });
}
