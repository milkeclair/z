import { produce } from '../../util/collections';
import { again, done, loop } from '../../util/loop';
import { pushStack, type Stack } from '../../util/stack';
import type { AstNode } from '../ast';
import { type ChildCursor, relatedChildCursor, syntaxChildCursor } from './children';

export type WalkControl = void | 'skip' | 'stop';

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

export type FoldStep<State> = {
  readonly state: State;
  readonly control?: WalkControl;
};

type FoldProgress<State> = {
  readonly result: State;
  readonly tasks: Stack<Task> | null;
};

export function foldAst<State>(
  root: AstNode,
  initial: State,
  reduce: (state: State, node: AstNode, depth: number) => FoldStep<State>,
  options: WalkOptions = {},
): State {
  if (!options.includeRelated) {
    return foldNodes(root, initial, reduce, syntaxChildCursor);
  }

  // ASTをキーとして保持し、重複の判定でノード自体をdraftへ変換しない。
  const result = produce({ seen: new Map<AstNode, true>(), read: () => initial }, (draft) => {
    const value = foldNodes(root, initial, reduce, relatedChildCursor, draft.seen);
    draft.read = () => value;
  });

  return result.read();
}

function foldNodes<State>(
  root: AstNode,
  initial: State,
  reduce: (state: State, node: AstNode, depth: number) => FoldStep<State>,
  childCursor: (node: AstNode) => ChildCursor | null,
  seen?: Map<AstNode, true>,
): State {
  const progress: FoldProgress<State> = {
    result: initial,
    tasks: pushStack({ kind: 'node', node: root, depth: 0 }),
  };

  return loop<FoldProgress<State>, State>(progress, (state) => {
    const stack = state.tasks;

    if (!stack) {
      return done(state.result);
    }

    const task = stack.value;
    const remaining = stack.next;

    if (task.kind === 'children') {
      const cursor = task.cursor;

      return cursor
        ? again({
            ...state,
            tasks: pushStack<Task>(
              { kind: 'node', node: cursor.node, depth: task.depth },
              pushStack<Task>(
                { kind: 'children', cursor: cursor.tail(), depth: task.depth },
                remaining,
              ),
            ),
          })
        : again({ ...state, tasks: remaining });
    }

    if (seen?.has(task.node)) {
      return again({ ...state, tasks: remaining });
    }

    const result = reduce(state.result, task.node, task.depth);

    if (result.control === 'stop') {
      return done(result.state);
    }

    seen?.set(task.node, true);

    return again({
      result: result.state,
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
