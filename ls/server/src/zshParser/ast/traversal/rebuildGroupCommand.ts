import type { AstNode, GroupCommandNode } from "..";
import { getMappedNode } from "./getMappedNode";
import type { NodeMap } from "./map";

export function rebuildGroupCommand(
	node: GroupCommandNode,
	mapped: NodeMap,
): AstNode {
	return {
		...node,
		body: getMappedNode({ mapped, node: node.body, kind: "list" }),
		block: {
			...node.block,
			always: node.block.always
				? getMappedNode({
						mapped,
						node: node.block.always,
						kind: "alwaysClause",
					})
				: null,
		},
		postBodyRedirects: node.postBodyRedirects.map((redirect) =>
			getMappedNode({ mapped, node: redirect, kind: "redirect" }),
		),
	};
}
