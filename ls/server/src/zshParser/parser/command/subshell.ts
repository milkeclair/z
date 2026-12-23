import type { SubshellCommandNode } from "../../ast";
import type { Token } from "../../lexer";
import type { ParserContext } from "../context";
import { enclosingRange } from "../enclosingRange";
import { rangeFromTokens } from "../rangeFromTokens";
import { readTrailingRedirects } from "../redirect/readTrailingRedirects";
import type { NodeResult, ParseState } from "../state";
import { advanceState } from "../state/advanceState";
import { currentToken } from "../state/cursor";
import { addDiagnostic } from "../state/diagnostic";
import { tokenSlice } from "../state/tokenSlice";
import { skipTrivia } from "../state/trivia";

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
		return unclosedSubshell({ closeState, openParen, startIndex, body });
	}
}

function isSubshellEnd(token: Pick<Token, "kind" | "metadata">): boolean {
	return token.kind === "eof" || token.metadata.operatorKind === "rightParen";
}

function unclosedSubshell({
	closeState,
	openParen,
	startIndex,
	body,
}: {
	readonly closeState: ParseState;
	readonly openParen: Token;
	readonly startIndex: number;
	readonly body: NodeResult<import("../../ast").ListNode>;
}): NodeResult<SubshellCommandNode> {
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
