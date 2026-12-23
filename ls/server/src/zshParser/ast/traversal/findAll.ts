import { pushStack, type Stack } from "../../../util/stack";
import { stackValues } from "../../../util/stackValues";
import type { AstNode } from "..";
import { foldAst, type WalkOptions } from "./foldAst";

function hasKind<K extends AstNode["kind"]>(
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

export function findAll<K extends AstNode["kind"]>({
	root,
	kind,
	options = {},
}: {
	readonly root: AstNode;
	readonly kind: K;
	readonly options?: WalkOptions;
}): readonly Extract<
	AstNode,
	{
		readonly kind: K;
	}
>[] {
	type Node = Extract<AstNode, { readonly kind: K }>;

	const nodes = foldAst<Stack<Node> | null>({
		root,
		initial: null,
		reduce: ({ previous, node }) => ({
			traversal: hasKind(node, kind) ? pushStack(node, previous) : previous,
		}),
		options,
	});

	return Array.from(stackValues(nodes)).toReversed();
}
