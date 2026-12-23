import type { Cursor } from "../../cursor";
import { current } from "../../cursor/current";
import { position } from "../../cursor/position";
import { createToken, type Token } from "../../token";
import { isHorizontalWhitespace } from "../predicate";
import type { ReadResult } from "./result";
import { readTextWhile } from "./text";

type WhitespaceReadContext = {
	readonly sourceFile: string;
	readonly cursor: Cursor;
};

export function readWhitespace({
	sourceFile,
	cursor,
}: WhitespaceReadContext): ReadResult<Token> {
	const start = position(cursor);
	const result = readTextWhile({
		cursor,
		shouldContinue: (nextCursor) => isHorizontalWhitespace(current(nextCursor)),
	});

	return {
		value: createToken({
			kind: "whitespace",
			value: result.value,
			sourceFile,
			range: { start, end: position(result.cursor) },
		}),
		cursor: result.cursor,
	};
}
