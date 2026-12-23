import type { AstNode, RedirectNode } from "..";
import { getMappedNode } from "./getMappedNode";
import type { NodeMap } from "./map";

export function rebuildRedirect(node: RedirectNode, mapped: NodeMap): AstNode {
	return {
		...node,
		target: node.target
			? getMappedNode({ mapped, node: node.target, kind: "word" })
			: null,
		hereDocument: node.hereDocument
			? getMappedNode({ mapped, node: node.hereDocument, kind: "hereDocument" })
			: null,
	};
}
