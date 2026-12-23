import type { AstNode } from "..";
import { syntaxChildCursor } from "./children";
import { cursorArray } from "./cursorArray";

export function* syntaxChildren(node: AstNode): Generator<AstNode> {
	yield* cursorArray(syntaxChildCursor(node));
}
