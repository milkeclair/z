import type { SimpleCommandNode } from "../../zshParser/ast";
import type { Cursor } from "./cursor";

export function callAt(
	cursor: Pick<Cursor, "position">,
): SimpleCommandNode | null {
	for (const node of cursor.position.path.toReversed()) {
		if (
			node.kind === "redirect" ||
			node.kind === "commandSubstitution" ||
			node.kind === "processSubstitution" ||
			node.kind === "subshellCommand"
		) {
			return null;
		}

		if (node.kind === "simpleCommand") {
			return node;
		}
	}

	return null;
}
