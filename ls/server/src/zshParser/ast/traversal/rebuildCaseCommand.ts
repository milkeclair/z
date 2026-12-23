import type { AstNode, CaseCommandNode } from "..";
import { getMappedNode } from "./getMappedNode";
import type { NodeMap } from "./map";

export function rebuildCaseCommand(
	node: CaseCommandNode,
	mapped: NodeMap,
): AstNode {
	return {
		...node,
		subject: node.subject
			? getMappedNode({ mapped, node: node.subject, kind: "word" })
			: null,
		arms: node.arms.map((arm) =>
			getMappedNode({ mapped, node: arm, kind: "caseArm" }),
		),
		syntax: {
			...node.syntax,
			postBodyRedirects: node.syntax.postBodyRedirects.map((redirect) =>
				getMappedNode({ mapped, node: redirect, kind: "redirect" }),
			),
		},
	};
}
