import { again } from "../../../util/again";
import { done } from "../../../util/done";
import { loop } from "../../../util/loop";
import type { AstNode } from "..";
import { type ChildCursor, syntaxChildCursor } from "./children";

export function forEachChild(
	node: AstNode,
	visit: (child: AstNode) => void,
): void {
	loop<ChildCursor | null, void>(syntaxChildCursor(node), (cursor) => {
		if (!cursor) {
			return done(undefined);
		}

		visit(cursor.node);

		return again(cursor.tail());
	});
}
