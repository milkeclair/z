import type { AstNode, AstNodeByKind } from '../ast';

export function isNodeKind<Kind extends keyof AstNodeByKind>(
  node: AstNode,
  kind: Kind,
): node is AstNodeByKind[Kind] {
  return node.kind === kind;
}
