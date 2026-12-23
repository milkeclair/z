import { again } from "../../../util/again";
import { done } from "../../../util/done";
import { loop } from "../../../util/loop";
import type { AstNode } from "..";
import type { ChildCursor } from "./children";

export function someChild(
	cursor: ChildCursor | null,
	predicate: (node: AstNode) => boolean,
): boolean {
	return loop<ChildCursor | null, boolean>(cursor, (current) =>
		!current
			? done(false)
			: predicate(current.node)
				? done(true)
				: again(current.tail()),
	);
}
