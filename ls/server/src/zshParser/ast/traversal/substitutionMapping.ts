import type { AstNode } from "..";
import { getMappedNode } from "./getMappedNode";
import type { NodeMap } from "./map";

export function substitutionMapping(
	node: Extract<
		AstNode,
		{ kind: "commandSubstitution" | "processSubstitution" }
	>,
	mapped: NodeMap,
): AstNode {
	return {
		...node,
		body: node.body
			? getMappedNode({ mapped, node: node.body, kind: "list" })
			: null,
	};
}
