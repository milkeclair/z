import type { AssignNode, AstNode } from "..";
import { getMappedNode } from "./getMappedNode";
import type { NodeMap } from "./map";

export function rebuildAssignment(node: AssignNode, mapped: NodeMap): AstNode {
	return {
		...node,
		target: {
			name: getMappedNode({
				mapped,
				node: node.target.name,
				kind: "variableName",
			}),
			subscript: node.target.subscript
				? getMappedNode({ mapped, node: node.target.subscript, kind: "word" })
				: null,
		},
		value: node.value
			? getMappedNode({ mapped, node: node.value, kind: "variableValue" })
			: null,
	};
}
