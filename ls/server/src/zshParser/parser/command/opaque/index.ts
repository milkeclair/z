import type { OpaqueCommandNode } from "../../../ast";
import { enclosingRange } from "../../enclosingRange";
import { rangeFromTokens } from "../../rangeFromTokens";
import { readTrailingRedirects } from "../../redirect/readTrailingRedirects";
import type { NodeResult, ParseState } from "../../state";
import { advanceState } from "../../state/advanceState";
import { currentToken } from "../../state/cursor";
import { addDiagnostic } from "../../state/diagnostic";
import { tokenSlice } from "../../state/tokenSlice";
import { textForRange } from "../../textForRange";
import { findLineBoundary } from "./findLineBoundary";
import { findOperatorEnd } from "./scan";

export function parseOpaqueCommand({
	parserState,
	readBodyRedirects,
}: {
	readonly parserState: ParseState;
	readonly readBodyRedirects: boolean;
}): NodeResult<OpaqueCommandNode> | null {
	const open = currentToken(parserState);

	if (
		open.metadata.operatorKind !== "conditionStart" &&
		open.metadata.operatorKind !== "arithmeticStart"
	) {
		return null;
	}

	const { endIndex, next, condition } = readExpression(open, parserState);
	const post =
		endIndex !== null && readBodyRedirects
			? readTrailingRedirects(next)
			: { parserState: next, redirects: [] };
	const tokens = tokenSlice({
		parserState: post.parserState,
		startIndex: parserState.index,
		endIndexExclusive: post.parserState.index,
	});

	const headerRange = rangeFromTokens(tokens, open.range);
	const range = enclosingRange(headerRange, post.redirects);

	return {
		node: {
			kind: "opaqueCommand",
			expression: {
				syntax: condition ? "condition" : "arithmetic",
				open: open.range,
				close:
					endIndex === null ? null : parserState.input.tokens[endIndex].range,
			},
			range,
			raw:
				range.end.offset === headerRange.end.offset
					? tokens.map((token) => token.value).join("")
					: textForRange(parserState.input.tokens, range),
			postBodyRedirects: post.redirects,
		},
		parserState: post.parserState,
	};
}

function readExpression(
	open: import("../../../lexer").Token,
	parserState: ParseState,
) {
	const condition = open.metadata.operatorKind === "conditionStart";
	const endIndex = findOperatorEnd({
		tokens: parserState.input.tokens,
		index: parserState.index + 1,
		endOperatorKind: condition ? "conditionEnd" : "arithmeticEnd",
	});
	const next =
		endIndex === null
			? {
					...addDiagnostic({
						parserState,
						kind: condition ? "missingConditionEnd" : "missingArithmeticEnd",
						message: condition
							? "Missing closing ]] for condition command"
							: "Missing closing )) for arithmetic command",
						tokens: [open],
					}),
					index: findLineBoundary(
						parserState.input.tokens,
						parserState.index + 1,
					),
				}
			: advanceState(parserState, endIndex - parserState.index + 1);

	return { endIndex, next, condition };
}
