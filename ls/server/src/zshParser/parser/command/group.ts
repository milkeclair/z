import type { AlwaysClauseNode, GroupCommandNode } from "../../ast";
import type { Token } from "../../lexer";
import type { ParserContext } from "../context";
import { enclosingRange, rangeFromTokens } from "../range";
import { readTrailingRedirects } from "../redirect";
import type { NodeResult, ParseState } from "../state";
import {
	addDiagnostic,
	advanceState,
	currentToken,
	skipInlineTrivia,
	skipTrivia,
	tokenSlice,
} from "../state";
import { parseCommand } from "./index";
import { skipCommandTerm } from "./term";

export function parseGroupCommand({
	parserState,
	context,
	readBodyRedirects,
}: {
	readonly parserState: ParseState;
	readonly context: ParserContext;
	readonly readBodyRedirects: boolean;
}): NodeResult<GroupCommandNode> {
	const openBrace = currentToken(parserState);
	const startIndex = parserState.index;
	const body = context.parseNestedList(advanceState(parserState), isGroupEnd);
	const closeState = skipTrivia(body.parserState);
	const closeToken = currentToken(closeState);

	if (closeToken.metadata.operatorKind === "rightBrace") {
		const nextState = advanceState(closeState);
		const always = readAlwaysClause({
			parserState: nextState,
			context,
			readBodyRedirects,
		});
		const postBodyRedirects = readBodyRedirects
			? readTrailingRedirects(always.parserState)
			: {
					redirects: [],
					parserState: always.parserState,
				};
		const tokens = tokenSlice({
			parserState: postBodyRedirects.parserState,
			startIndex,
			endIndexExclusive: postBodyRedirects.parserState.index,
		});

		return {
			node: {
				kind: "groupCommand",
				range: enclosingRange(rangeFromTokens(tokens, openBrace.range), [
					...postBodyRedirects.redirects,
					...(always.node ? [always.node] : []),
				]),
				block: {
					openBrace: openBrace.range,
					closeBrace: closeToken.range,
					always: always.node,
				},
				body: body.node,
				postBodyRedirects: postBodyRedirects.redirects,
			},
			parserState: postBodyRedirects.parserState,
		};
	} else {
		const diagnosed = addDiagnostic({
			parserState: closeState,
			kind: "missingClosingBrace",
			message: "Missing closing brace for group command",
			tokens: [openBrace],
		});
		const tokens = tokenSlice({
			parserState: diagnosed,
			startIndex,
			endIndexExclusive: diagnosed.index,
		});

		return {
			node: {
				kind: "groupCommand",
				range: rangeFromTokens(tokens, openBrace.range),
				block: { openBrace: openBrace.range, closeBrace: null, always: null },
				body: body.node,
				postBodyRedirects: [],
			},
			parserState: diagnosed,
		};
	}
}

function isGroupEnd(token: Token): boolean {
	return token.kind === "eof" || token.metadata.operatorKind === "rightBrace";
}

function readAlwaysClause({
	parserState,
	context,
	readBodyRedirects,
}: {
	readonly parserState: ParseState;
	readonly context: ParserContext;
	readonly readBodyRedirects: boolean;
}): NodeResult<AlwaysClauseNode | null> {
	const current = skipInlineTrivia(parserState);
	const token = currentToken(current);

	if (
		token.kind !== "word" ||
		token.metadata.quoted ||
		token.value !== "always"
	) {
		return {
			node: null,
			parserState,
		};
	} else {
		const bodyState = skipCommandTerm(advanceState(current));
		const bodyStart = currentToken(bodyState);

		if (bodyStart.metadata.operatorKind !== "leftBrace") {
			return {
				node: null,
				parserState,
			};
		} else {
			const body = parseCommand({
				parserState: bodyState,
				context,
				readBodyRedirects,
			});

			if (body.node.kind !== "groupCommand" && body.node.kind !== "unknown") {
				throw new Error("Expected group or partial unknown for always body");
			}

			return {
				node: {
					kind: "alwaysClause",
					range: {
						start: token.range.start,
						end: body.node.range.end,
					},
					keyword: token.range,
					body: body.node,
				},
				parserState: body.parserState,
			};
		}
	}
}
