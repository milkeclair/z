import { pushStack, type Stack, stackValues } from '../../util/stack';
import type { AstNode, AstNodeByKind } from '../ast';
import { foldAst } from './fold';
import { isNodeKind } from './kind';

/** 指定した種類を所有される構文から取得する。関連辺も走査する処理はfoldAstで行う。 */
export function findAll<K extends AstNode['kind']>(
  root: AstNode,
  kind: K,
): readonly AstNodeByKind[K][] {
  type Node = AstNodeByKind[K];

  const nodes = foldAst<Stack<Node> | null>(root, {
    initial: null,
    reduce: (previous, { node }) => ({
      accumulator: isNodeKind(node, kind) ? pushStack(node, previous) : previous,
    }),
  });

  return Array.from(stackValues(nodes)).toReversed();
}
