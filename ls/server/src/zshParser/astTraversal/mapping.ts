import type { AstNode } from '../ast';

type AstKind = AstNode['kind'];

export type NodeByKind = {
  readonly [Kind in AstKind]: Extract<AstNode, { readonly kind: Kind }>;
};

export type ChildMapper = <Kind extends AstKind>(
  node: NodeByKind[Kind] & { readonly kind: Kind },
) => NodeByKind[Kind];

export type NodeRebuilders = {
  readonly [Kind in AstKind]: (node: NodeByKind[Kind], mapChild: ChildMapper) => NodeByKind[Kind];
};

function matchesKind<Kind extends AstKind>(node: AstNode, kind: Kind): node is NodeByKind[Kind] {
  return node.kind === kind;
}

/** 変換済み参照の取得時にノード種別を確認する。未変換の子は元の参照を使う。 */
export function childMapper(mapped: ReadonlyMap<AstNode, () => AstNode>): ChildMapper {
  return (node) => {
    const result = mapped.get(node)?.() ?? node;

    if (!matchesKind(result, node.kind)) {
      throw new Error('AST transformation changed a node kind');
    }

    return result;
  };
}
