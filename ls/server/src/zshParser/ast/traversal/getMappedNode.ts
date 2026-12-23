import type { AstNode } from "..";
import type { NodeMap } from "./map";

function ofKind<K extends AstNode["kind"]>(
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

export function getMappedNode<K extends AstNode["kind"]>({
	mapped,
	node,
	kind,
}: {
	readonly mapped: NodeMap;
	readonly node: AstNode;
	readonly kind: K;
}): Extract<
	AstNode,
	{
		readonly kind: K;
	}
> {
	const result = mapped.get(node)?.() ?? node;

	if (!ofKind(result, kind)) {
		throw new Error("AST transformation changed a node kind");
	}

	return result;
}
