import type { AstNode } from "..";
import type { ChildCursor } from "./children";

export function fromArray(
	nodes: readonly AstNode[],
	index = 0,
): ChildCursor | null {
	const node = nodes[index];

	return node ? { node, tail: () => fromArray(nodes, index + 1) } : null;
}
