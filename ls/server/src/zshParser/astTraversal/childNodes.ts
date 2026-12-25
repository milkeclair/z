import { appendItems, collectArray } from '../../util/collections';
import { again, done, loop } from '../../util/loop';
import type { AstNode } from '../ast';
import { type ChildCursor, relatedChildCursor, syntaxChildCursor } from './children';

function cursorArray(cursor: ChildCursor | null): readonly AstNode[] {
  return loop<
    {
      readonly cursor: ChildCursor | null;
      readonly nodes: ReadonlyArray<AstNode>;
    },
    readonly AstNode[]
  >({ cursor, nodes: collectArray() }, (state) =>
    state.cursor
      ? again({ cursor: state.cursor.tail(), nodes: appendItems(state.nodes, state.cursor.node) })
      : done(state.nodes),
  );
}

export function* syntaxChildren(node: AstNode): Generator<AstNode> {
  yield* cursorArray(syntaxChildCursor(node));
}

export function* withRelatedChildren(node: AstNode): Generator<AstNode> {
  yield* cursorArray(relatedChildCursor(node));
}

export function forEachChild(node: AstNode, visit: (child: AstNode) => void): void {
  loop<ChildCursor | null, void>(syntaxChildCursor(node), (cursor) => {
    if (!cursor) {
      return done(undefined);
    }

    visit(cursor.node);

    return again(cursor.tail());
  });
}
