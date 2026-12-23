import type { AstNode } from "..";

export function contains(node: AstNode, offset: number): boolean {
	return node.range.start.offset <= offset && offset < node.range.end.offset;
}
