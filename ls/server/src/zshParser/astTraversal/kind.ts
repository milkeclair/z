import type { AstKind, AstNode, AstNodeOf } from '../ast';

export function isNodeKind<Kind extends AstKind>(
  node: AstNode,
  kind: Kind,
): node is AstNodeOf<Kind> {
  return node.kind === kind;
}
