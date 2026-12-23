import type { AstNode } from "..";
import { getMappedNode } from "./getMappedNode";
import type { NodeMap } from "./map";

export function conditionLoopMapping(
	node: Extract<AstNode, { kind: "whileCommand" | "untilCommand" }>,
	mapped: NodeMap,
): AstNode {
	return {
		...node,
		condition: getMappedNode({
			mapped,
			node: node.condition,
			kind: "list",
		}),
		body: getMappedNode({ mapped, node: node.body, kind: "list" }),
		syntax: {
			...node.syntax,
			postBodyRedirects: node.syntax.postBodyRedirects.map((redirect) =>
				getMappedNode({ mapped, node: redirect, kind: "redirect" }),
			),
		},
	};
}
