import type { AstKind, AstNode, AstNodeOf } from '../ast';
import { isNodeKind } from './kind';

type NodeOf<Kind extends AstKind> = AstNodeOf<Kind> & { readonly kind: Kind };

/** 必須・任意・複数の子参照は、同じ変換済み参照の索引を使う。 */
export type ChildMapper = {
  readonly node: <Kind extends AstKind>(node: NodeOf<Kind>) => AstNodeOf<Kind>;
  readonly optional: <Kind extends AstKind>(node: NodeOf<Kind> | null) => AstNodeOf<Kind> | null;
  readonly list: <Kind extends AstKind>(
    nodes: readonly NodeOf<Kind>[],
  ) => readonly AstNodeOf<Kind>[];
};

export type NodeRebuilders = {
  readonly [Kind in AstKind]: (node: AstNodeOf<Kind>, mapChild: ChildMapper) => AstNodeOf<Kind>;
};

/** 変換済み参照の取得時にノード種別を確認する。未変換の子は元の参照を使う。 */
export function childMapper(mapped: ReadonlyMap<AstNode, AstNode>): ChildMapper {
  function required<Kind extends AstKind>(node: NodeOf<Kind>): AstNodeOf<Kind> {
    const result = mapped.get(node) ?? node;

    if (!isNodeKind(result, node.kind)) {
      throw new Error('AST transformation changed a node kind');
    }

    return result;
  }

  return {
    node: required,
    optional: (node) => (node ? required(node) : null),
    list: (nodes) => nodes.map((node) => required(node)),
  };
}
