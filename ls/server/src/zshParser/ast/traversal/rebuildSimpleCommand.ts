import type { AstNode, SimpleCommandNode } from "..";
import { getMappedNode } from "./getMappedNode";
import type { NodeMap } from "./map";
import { rebuildSemantic } from "./rebuildSemantic";

export function rebuildSimpleCommand(
	node: SimpleCommandNode,
	mapped: NodeMap,
): AstNode {
	return {
		...node,
		semantic: rebuildSemantic(node.semantic, mapped),
		prefix: {
			precommandModifiers: node.prefix.precommandModifiers.map((modifier) =>
				getMappedNode({ mapped, node: modifier, kind: "precommandModifier" }),
			),
			prefixAssignments: node.prefix.prefixAssignments.map((assignment) =>
				getMappedNode({ mapped, node: assignment, kind: "assign" }),
			),
		},
		invocation: {
			commandName: node.invocation.commandName
				? getMappedNode({
						mapped,
						node: node.invocation.commandName,
						kind: "commandName",
					})
				: null,
			arguments: node.invocation.arguments.map((word) =>
				getMappedNode({ mapped, node: word, kind: "word" }),
			),
			redirects: node.invocation.redirects.map((redirect) =>
				getMappedNode({ mapped, node: redirect, kind: "redirect" }),
			),
		},
	};
}
