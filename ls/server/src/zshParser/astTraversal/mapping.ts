import type { AstNode, AstNodeByKind } from '../ast';
import { isNodeKind } from './kind';

type AstKind = AstNode['kind'];

export type ChildMapper = <Kind extends AstKind>(
  node: AstNodeByKind[Kind] & { readonly kind: Kind },
) => AstNodeByKind[Kind];

export type NodeRebuilders = {
  readonly [Kind in AstKind]: (
    node: AstNodeByKind[Kind],
    mapChild: ChildMapper,
  ) => AstNodeByKind[Kind];
};

/** 変換済み参照の取得時にノード種別を確認する。未変換の子は元の参照を使う。 */
export function childMapper(mapped: ReadonlyMap<AstNode, () => AstNode>): ChildMapper {
  return (node) => {
    const result = mapped.get(node)?.() ?? node;

    if (!isNodeKind(result, node.kind)) {
      throw new Error('AST transformation changed a node kind');
    }

    return result;
  };
}
