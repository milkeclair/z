import type { AstNode } from "..";
import type { ChildCursor } from "./children";

export function one(node: AstNode | null | undefined): ChildCursor | null {
	return node ? { node, tail: () => null } : null;
}
