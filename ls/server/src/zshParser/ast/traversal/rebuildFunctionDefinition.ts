import type { AstNode, FunctionDefinitionNode } from "..";
import { getMappedNode } from "./getMappedNode";
import type { NodeMap } from "./map";

export function rebuildFunctionDefinition(
	node: FunctionDefinitionNode,
	mapped: NodeMap,
): AstNode {
	const { header } = node;

	return {
		...node,
		header: {
			...header,
			options: header.options.map((option) =>
				getMappedNode({ mapped, node: option, kind: "option" }),
			),
			names: header.names.map((word) =>
				getMappedNode({ mapped, node: word, kind: "word" }),
			),
			leadingDoc: header.leadingDoc
				? getMappedNode({ mapped, node: header.leadingDoc, kind: "docBlock" })
				: null,
		},
		body: getMappedNode({ mapped, node: node.body, kind: node.body.kind }),
		postBodyRedirects: node.postBodyRedirects.map((redirect) =>
			getMappedNode({ mapped, node: redirect, kind: "redirect" }),
		),
	};
}
