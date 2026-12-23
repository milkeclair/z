import type { CompoundCommandNode } from "../../../ast";
import type { Token } from "../../../lexer";
import type { ParserContext } from "../../context";
import { enclosingRange } from "../../enclosingRange";
import { rangeFromTokens } from "../../rangeFromTokens";
import { readTrailingRedirects } from "../../redirect/readTrailingRedirects";
import type { NodeResult, ParseState } from "../../state";
import { advanceState } from "../../state/advanceState";
import { currentToken } from "../../state/cursor";
import { tokenSlice } from "../../state/tokenSlice";
import { textForRange } from "../../textForRange";
import { readCaseBody } from "./case";
import { readIfBody } from "./conditional";
import { readIterationBody } from "./iteration";
import { readLoopBody } from "./readLoopBody";
import { takeKeyword } from "./takeKeyword";
import type { CompoundContents } from "./types";

function readCompoundContents({
	parserState,
	context,
	open,
	closeWord,
}: {
	readonly parserState: ParseState;
	readonly context: ParserContext;
	readonly open: Token;
	readonly closeWord: string;
}): NodeResult<CompoundContents> {
	switch (open.value) {
		case "if":
			return readIfBody({ parserState, context, open });
		case "while":
			return readLoopBody({ parserState, context, kind: "whileCommand" });
		case "until":
			return readLoopBody({ parserState, context, kind: "untilCommand" });
		case "case":
			return readCaseBody(parserState, context);
		default:
			return readIterationBody({
				parserState,
				context,
				syntax: open.value,
				closeWord,
			});
	}
}

export function parseCompoundWithin({
	parserState,
	context,
	redirects,
	closeWord,
}: {
	readonly parserState: ParseState;
	readonly context: ParserContext;
	readonly redirects: boolean;
	readonly closeWord: string;
}): NodeResult<CompoundCommandNode> {
	const open = currentToken(parserState);
	const contents = readCompoundContents({
		parserState: advanceState(parserState),
		context,
		open,
		closeWord,
	});
	const close = takeKeyword(contents.parserState, closeWord);
	const post = redirects
		? readTrailingRedirects(close.parserState)
		: { parserState: close.parserState, redirects: [] };
	const tokens = tokenSlice({
		parserState: post.parserState,
		startIndex: parserState.index,
		endIndexExclusive: post.parserState.index,
	});

	const headerRange = rangeFromTokens(tokens, open.range);
	const range = enclosingRange(headerRange, post.redirects);
	const base = {
		range,
		syntax: {
			raw:
				range.end.offset === headerRange.end.offset
					? tokens.map((token) => token.value).join("")
					: textForRange(parserState.input.tokens, range),
			keyword: open.range,
			close: close.token?.range ?? null,
			postBodyRedirects: post.redirects,
		},
	};

	return { node: { ...base, ...contents.node }, parserState: post.parserState };
}
