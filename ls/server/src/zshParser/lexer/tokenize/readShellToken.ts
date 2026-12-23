import type { OperatorDefinition } from "../character";
import type { Cursor } from "../cursor";
import { position } from "../cursor/position";
import type { LexicalContext } from "./context";
import { findOperator } from "./findOperator";
import { isDollarOpen } from "./isDollarOpen";
import { isProcessOpen } from "./isProcessOpen";
import { singleToken } from "./singleToken";
import type { TokenReader, TokenReadResult } from "./step";
import { wordToken } from "./wordToken";

function operatorAt(
	cursor: Cursor,
	context: LexicalContext,
): OperatorDefinition | null {
	const found = findOperator(cursor);

	if (found?.kind === "arithmeticEnd" && context.kind !== "arithmetic") {
		return { value: ")", kind: "rightParen" };
	}

	const arithmetic = context.kind === "arithmetic" || context.kind === "math";

	if (
		found?.kind === "arithmeticStart" &&
		(isProcessOpen(context, position(cursor).offset) ||
			(arithmetic && !isDollarOpen(context, position(cursor).offset)))
	) {
		return { value: "(", kind: "leftParen" };
	}

	return found;
}

export function readShellToken({
	cursor,
	context,
	reader,
	isWordBoundary,
}: {
	readonly cursor: Cursor;
	readonly context: LexicalContext;
	readonly reader: Pick<TokenReader, "operator" | "word">;
	readonly isWordBoundary: (cursor: Cursor) => boolean;
}): TokenReadResult {
	const operator = operatorAt(cursor, context);

	return operator
		? singleToken(reader.operator(cursor, operator))
		: wordToken(reader.word(cursor, isWordBoundary));
}
