import type { AstNode } from "..";
import { cursorArray } from "./cursorArray";
import { relatedChildCursor } from "./relatedChildCursor";

export function* withRelatedChildren(node: AstNode): Generator<AstNode> {
	yield* cursorArray(relatedChildCursor(node));
}
