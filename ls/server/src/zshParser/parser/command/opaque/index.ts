import type { OpaqueCommandNode } from "../../../ast";
import { enclosingRange, rangeFromTokens, textForRange } from "../../range";
import { readPostCommandRedirects } from "../../redirect";
import type { NodeResult, ParseState } from "../../state";
import {
	addDiagnostic,
	advanceState,
	currentToken,
	tokenSlice,
} from "../../state";
import { findLineBoundaryIndex, findOperatorEndIndex } from "./scan";

export function parseOpaqueCommandIfStart({
	parserState,
	readPostBodyRedirects,
}: {
	readonly parserState: ParseState;
	readonly readPostBodyRedirects: boolean;
}): NodeResult<OpaqueCommandNode> | null {
	const open = currentToken(parserState);

	if (
		open.operatorKind !== "conditionStart" &&
		open.operatorKind !== "arithmeticStart"
	) {
		return null;
	}

	const condition = open.operatorKind === "conditionStart";
	const endIndex = findOperatorEndIndex({
		tokens: parserState.tokens,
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
					index: findLineBoundaryIndex(
						parserState.tokens,
						parserState.index + 1,
					),
				}
			: advanceState(parserState, endIndex - parserState.index + 1);
	const post =
		endIndex !== null && readPostBodyRedirects
			? readPostCommandRedirects(next)
			: { parserState: next, redirects: [] };
	const tokens = tokenSlice(
		post.parserState,
		parserState.index,
		post.parserState.index,
	);

	const headerRange = rangeFromTokens(tokens, open.range);
	const range = enclosingRange(headerRange, post.redirects);

	return {
		node: {
			kind: "opaqueCommand",
			syntax: condition ? "condition" : "arithmetic",
			range,
			raw:
				range.end.offset === headerRange.end.offset
					? tokens.map((token) => token.value).join("")
					: textForRange(parserState.tokens, range),
			open: open.range,
			close: endIndex === null ? null : parserState.tokens[endIndex].range,
			postBodyRedirects: post.redirects,
		},
		parserState: post.parserState,
	};
}
