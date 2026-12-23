import { again } from "../../../../util/again";
import { done } from "../../../../util/done";
import { loop } from "../../../../util/loop";
import type { Token } from "../../../lexer";

export function findLineBoundary(
	tokens: readonly Token[],
	index: number,
): number {
	return loop(index, (cursor) => {
		const token = tokens[cursor];

		return token && token.kind !== "eof" && token.kind !== "newline"
			? again(cursor + 1)
			: done(cursor);
	});
}
