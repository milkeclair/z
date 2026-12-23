import type { AstNode, IfCommandNode } from "..";
import { getMappedNode } from "./getMappedNode";
import type { NodeMap } from "./map";

export function rebuildIfCommand(
	node: IfCommandNode,
	mapped: NodeMap,
): AstNode {
	return {
		...node,
		branches: node.branches.map((branch) =>
			getMappedNode({ mapped, node: branch, kind: "ifBranch" }),
		),
		elseBody: node.elseBody
			? getMappedNode({ mapped, node: node.elseBody, kind: "list" })
			: null,
		syntax: {
			...node.syntax,
			postBodyRedirects: node.syntax.postBodyRedirects.map((redirect) =>
				getMappedNode({ mapped, node: redirect, kind: "redirect" }),
			),
		},
	};
}
