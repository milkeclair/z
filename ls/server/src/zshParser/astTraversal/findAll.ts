import { pushStack, type Stack, stackValues } from '../../util/stack';
import type { AstNode, AstNodeByKind } from '../ast';
import { foldAst, type WalkOptions } from './fold';
import { isNodeKind } from './kind';

export function findAll<K extends AstNode['kind']>(
  root: AstNode,
  kind: K,
  options: WalkOptions = {},
): readonly AstNodeByKind[K][] {
  type Node = AstNodeByKind[K];

  const nodes = foldAst<Stack<Node> | null>(root, {
    initial: null,
    reduce: (previous, { node }) => ({
      accumulator: isNodeKind(node, kind) ? pushStack(node, previous) : previous,
    }),
    ...options,
  });

  return Array.from(stackValues(nodes)).toReversed();
}
