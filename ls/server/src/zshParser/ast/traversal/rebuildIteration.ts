import type {
	AstNode,
	ForCommandNode,
	ForeachCommandNode,
	SelectCommandNode,
} from "..";
import { getMappedNode } from "./getMappedNode";
import type { NodeMap } from "./map";

export function rebuildIteration(
	node: ForCommandNode | SelectCommandNode | ForeachCommandNode,
	mapped: NodeMap,
): AstNode {
	return {
		...node,
		header: {
			variables: node.header.variables.map((word) =>
				getMappedNode({ mapped, node: word, kind: "word" }),
			),
			words:
				node.header.words?.map((word) =>
					getMappedNode({ mapped, node: word, kind: "word" }),
				) ?? null,
			arithmetic: node.header.arithmetic
				? getMappedNode({
						mapped,
						node: node.header.arithmetic,
						kind: "arithmeticExpansion",
					})
				: null,
		},
		body: getMappedNode({ mapped, node: node.body, kind: "list" }),
		syntax: {
			...node.syntax,
			postBodyRedirects: node.syntax.postBodyRedirects.map((redirect) =>
				getMappedNode({ mapped, node: redirect, kind: "redirect" }),
			),
		},
	};
}
