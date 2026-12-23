import type { AstNode } from "..";

type Nodes = { [Node in AstNode as Node["kind"]]: Node };

export type Visitors<Result, Context = void> = {
	readonly [Kind in keyof Nodes]: (
		node: Nodes[Kind],
		context: Context,
	) => Result;
};

export function visitNode<Kind extends keyof Nodes, Result, Context = void>({
	node,
	visitors,
	context,
}: {
	readonly node: Nodes[Kind] & { readonly kind: Kind };
	readonly visitors: Visitors<Result, Context>;
	readonly context: Context;
}): Result {
	return visitors[node.kind](node, context);
}
