import { pushStack, type Stack, stackValues } from '../../util/stack';
import type { AstNode } from '../ast';
import { foldAst, type WalkOptions } from './fold';

function hasKind<K extends AstNode['kind']>(
  node: AstNode,
  kind: K,
): node is Extract<
  AstNode,
  {
    readonly kind: K;
  }
> {
  return node.kind === kind;
}

export function findAll<K extends AstNode['kind']>(
  root: AstNode,
  kind: K,
  options: WalkOptions = {},
): readonly Extract<
  AstNode,
  {
    readonly kind: K;
  }
>[] {
  type Node = Extract<AstNode, { readonly kind: K }>;

  const nodes = foldAst<Stack<Node> | null>(
    root,
    null,
    (previous, node) => ({ state: hasKind(node, kind) ? pushStack(node, previous) : previous }),
    options,
  );

  return Array.from(stackValues(nodes)).toReversed();
}
