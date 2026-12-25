import { castDraft } from 'immer';
import { produce } from '../../util/collections';
import { again, done, loop } from '../../util/loop';
import { pushStack, type Stack } from '../../util/stack';
import type { AstNode, FileNode } from '../ast';
import { type ChildCursor, relatedChildCursor, someChild } from './children';
import { childMapper } from './mapping';
import { rebuildNode } from './rebuildNode';

type Frame = {
  readonly node: AstNode;
  readonly children: ChildCursor | null;
};

/** 関連辺を含む共有ノードを1回だけ変換する。shouldVisitがfalseの部分木は元の参照を保つ。 */
export function mapAst(
  file: FileNode,
  transform: (node: AstNode) => AstNode,
  shouldVisit?: (node: AstNode) => boolean,
): FileNode {
  const mapped = new Map<AstNode, () => AstNode>();
  const active = new Map<AstNode, true>([[file, true]]);
  const initial = pushStack<Frame>({ node: file, children: relatedChildCursor(file) });

  const result = produce({ mapped, active }, ({ mapped, active }) => {
    const mapChild = childMapper(mapped);
    loop<Stack<Frame> | null, void>(initial, (stack) => {
      if (!stack) {
        return done(undefined);
      }

      const frame = stack.value;
      const child = frame.children;

      if (child) {
        const frames = pushStack({ ...frame, children: child.tail() }, stack.next);

        if (shouldVisit && !shouldVisit(child.node)) {
          return again(frames);
        }

        if (active.has(castDraft(child.node))) {
          throw new Error('Cyclic AST ownership');
        }

        if (mapped.has(castDraft(child.node))) {
          return again(frames);
        }

        active.set(castDraft(child.node), true);

        return again(
          pushStack({ node: child.node, children: relatedChildCursor(child.node) }, frames),
        );
      }

      const changed = someChild(
        relatedChildCursor(frame.node),
        (source) => (mapped.get(castDraft(source))?.() ?? source) !== source,
      );
      const node = changed ? rebuildNode(frame.node, mapChild) : frame.node;
      const transformed = transform(node);

      if (transformed.kind !== node.kind) {
        throw new Error('AST transformation changed a node kind');
      }

      // 関数を介して保持し、共有ノードをdraftに変換せず元の参照を返す。
      mapped.set(castDraft(frame.node), () => transformed);
      active.delete(castDraft(frame.node));

      return again(stack.next);
    });
  });

  return childMapper(result.mapped)(file);
}
