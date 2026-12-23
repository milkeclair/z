import type { WordNode } from "../../zshParser/ast";
import { callAt } from "./callAt";
import type { Cursor } from "./cursor";
import { inside } from "./inside";

export function argumentAt(cursor: Cursor): WordNode | null {
	return (
		callAt(cursor)?.invocation.arguments.find((word) =>
			inside(word.range, cursor.position.offset),
		) ?? null
	);
}
