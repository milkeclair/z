import { again } from "../../../util/again";
import { appendItems } from "../../../util/appendItems";
import { collectArray } from "../../../util/collectArray";
import { done } from "../../../util/done";
import { loop } from "../../../util/loop";
import type { AstNode } from "..";
import type { ChildCursor } from "./children";

export function cursorArray(cursor: ChildCursor | null): readonly AstNode[] {
	return loop<
		{
			readonly cursor: ChildCursor | null;
			readonly nodes: ReadonlyArray<AstNode>;
		},
		readonly AstNode[]
	>({ cursor, nodes: collectArray() }, (traversal) =>
		traversal.cursor
			? again({
					cursor: traversal.cursor.tail(),
					nodes: appendItems(traversal.nodes, traversal.cursor.node),
				})
			: done(traversal.nodes),
	);
}
