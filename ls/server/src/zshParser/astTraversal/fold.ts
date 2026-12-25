import { produce } from '../../util/collections';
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

  // ASTをキーとして保持し、重複の判定でノード自体をdraftへ変換しない。
  const result = produce(
    { seen: new Map<AstNode, true>(), read: () => operation.initial },
    (draft) => {
      const value = foldNodes({
        root,
        operation,
        childCursor: relatedChildCursor,
        seen: draft.seen,
      });
      draft.read = () => value;
    },
  );

  return result.read();
}

function foldNodes<Accumulator>({
  root,
  operation,
  childCursor,
  seen,
}: {
  readonly root: AstNode;
  readonly operation: FoldOperation<Accumulator>;
  readonly childCursor: (node: AstNode) => ChildCursor | null;
  readonly seen?: Map<AstNode, true>;
}): Accumulator {
  const progress: FoldProgress<Accumulator> = {
    accumulator: operation.initial,
    tasks: pushStack({ kind: 'node', node: root, depth: 0 }),
  };

  return loop<FoldProgress<Accumulator>, Accumulator>(progress, (current) => {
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

    if (seen?.has(task.node)) {
      return again({ ...current, tasks: remaining });
    }

    const result = operation.reduce(current.accumulator, task.node, task.depth);

    if (result.control === 'stop') {
      return done(result.accumulator);
    }

    seen?.set(task.node, true);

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
