import { again, done, loop } from "../../../../util/loop";
import type { OperatorKind, Token } from "../../../lexer";
import { delimitedEnd } from "../../../lexer/delimiter";

export function findOperatorEnd({
	tokens,
	index,
	endOperatorKind,
}: {
	readonly tokens: readonly Token[];
	readonly index: number;
	readonly endOperatorKind: OperatorKind;
}): number | null {
	const start = index - 1;
	const text = tokens
		.slice(start)
		.map((token) => token.value)
		.join("");
	const end = delimitedEnd({
		text,
		start: 0,
		kind: endOperatorKind === "conditionEnd" ? "condition" : "arithmetic",
	});

	if (end === null) {
		return null;
	}

	const initial = { index: start, length: 0 };

	return loop<typeof initial, number | null>(initial, (parserState) => {
		const token = tokens[parserState.index];

		if (!token) {
			return done(null);
		}

		const length = parserState.length + token.value.length;

		return length >= end
			? done(parserState.index)
			: again({ index: parserState.index + 1, length });
	});
}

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
