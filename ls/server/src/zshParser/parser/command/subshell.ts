import type { SubshellCommandNode } from "../../ast";
import type { Token } from "../../lexer";
import type { ParserContext } from "../context";
import { enclosingRange, rangeFromTokens } from "../range";
import { readTrailingRedirects } from "../redirect";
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
	readBodyRedirects,
}: {
	readonly parserState: ParseState;
	readonly context: ParserContext;
	readonly readBodyRedirects: boolean;
}): NodeResult<SubshellCommandNode> {
	const openParen = currentToken(parserState);
	const startIndex = parserState.index;
	const body = context.parseNestedList(
		advanceState(parserState),
		isSubshellEnd,
	);
	const closeState = skipTrivia(body.parserState);
	const closeToken = currentToken(closeState);

	if (closeToken.metadata.operatorKind === "rightParen") {
		const nextState = advanceState(closeState);
		const postBodyRedirects = readBodyRedirects
			? readTrailingRedirects(nextState)
			: {
					redirects: [],
					parserState: nextState,
				};
		const tokens = tokenSlice({
			parserState: postBodyRedirects.parserState,
			startIndex,
			endIndexExclusive: postBodyRedirects.parserState.index,
		});

		return {
			node: {
				kind: "subshellCommand",
				range: enclosingRange(
					rangeFromTokens(tokens, openParen.range),
					postBodyRedirects.redirects,
				),
				parentheses: {
					openParen: openParen.range,
					closeParen: closeToken.range,
				},
				body: body.node,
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
		const tokens = tokenSlice({
			parserState: diagnosed,
			startIndex,
			endIndexExclusive: diagnosed.index,
		});

		return {
			node: {
				kind: "subshellCommand",
				range: rangeFromTokens(tokens, openParen.range),
				parentheses: { openParen: openParen.range, closeParen: null },
				body: body.node,
				postBodyRedirects: [],
			},
			parserState: diagnosed,
		};
	}
}

function isSubshellEnd(token: Token): boolean {
	return token.kind === "eof" || token.metadata.operatorKind === "rightParen";
}
