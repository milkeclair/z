import type { SubshellCommandNode } from "../../ast";
import type { Token } from "../../lexer";
import type { ParserContext } from "../context";
import { enclosingRange, rangeFromTokens } from "../range";
import { readPostCommandRedirects } from "../redirect";
import type { NodeResult, ParseState } from "../state";
import {
	addDiagnostic,
	advanceState,
	currentToken,
	skipTrivia,
	tokenSlice,
} from "../state";

export function parseSubshellCommand({
	parserState,
	context,
	readPostBodyRedirects,
}: {
	readonly parserState: ParseState;
	readonly context: ParserContext;
	readonly readPostBodyRedirects: boolean;
}): NodeResult<SubshellCommandNode> {
	const openParen = currentToken(parserState);
	const startIndex = parserState.index;
	const body = context.parseNestedList(
		advanceState(parserState),
		isSubshellEnd,
	);
	const closeState = skipTrivia(body.parserState);
	const closeToken = currentToken(closeState);

	if (closeToken.operatorKind === "rightParen") {
		const nextState = advanceState(closeState);
		const postBodyRedirects = readPostBodyRedirects
			? readPostCommandRedirects(nextState)
			: {
					redirects: [],
					parserState: nextState,
				};
		const tokens = tokenSlice(
			postBodyRedirects.parserState,
			startIndex,
			postBodyRedirects.parserState.index,
		);

		return {
			node: {
				kind: "subshellCommand",
				range: enclosingRange(
					rangeFromTokens(tokens, openParen.range),
					postBodyRedirects.redirects,
				),
				openParen: openParen.range,
				body: body.node,
				closeParen: closeToken.range,
				postBodyRedirects: postBodyRedirects.redirects,
			},
			parserState: postBodyRedirects.parserState,
		};
	} else {
		const diagnosed = addDiagnostic({
			parserState: closeState,
			kind: "missingClosingParen",
			message: "Missing closing parenthesis for subshell command",
			tokens: [openParen],
		});
		const tokens = tokenSlice(diagnosed, startIndex, diagnosed.index);

		return {
			node: {
				kind: "subshellCommand",
				range: rangeFromTokens(tokens, openParen.range),
				openParen: openParen.range,
				body: body.node,
				closeParen: null,
				postBodyRedirects: [],
			},
			parserState: diagnosed,
		};
	}
}

function isSubshellEnd(token: Token): boolean {
	return token.kind === "eof" || token.operatorKind === "rightParen";
}
