import type { CommandNode, CompoundCommandNode, ListNode } from "../../../ast";
import type { Token } from "../../../lexer";
import type { ParserContext } from "../../context";
import { enclosingRange } from "../../enclosingRange";
import { rangeFromTokens } from "../../rangeFromTokens";
import { readTrailingRedirects } from "../../redirect/readTrailingRedirects";
import type { NodeResult, ParseState } from "../../state";
import { advanceState } from "../../state/advanceState";
import { currentToken } from "../../state/cursor";
import { tokenSlice } from "../../state/tokenSlice";
import { skipTrivia } from "../../state/trivia";
import { textForRange } from "../../textForRange";
import { readWordNode } from "../../word/composite";
import { findLineBoundary } from "../opaque/findLineBoundary";
import { skipCommandTerm } from "../term";
import { readCaseBody } from "./case";
import { readIfBody } from "./conditional";
import { isWord } from "./isWord";
import { readIterationBody } from "./iteration";
import { readLoopBody } from "./readLoopBody";
import { isWordStart } from "./syntax";
import { takeKeyword } from "./takeKeyword";
import type { CompoundContents } from "./types";

export function parseCompoundCommand({
	parserState,
	context,
	readBodyRedirects,
}: {
	readonly parserState: ParseState;
	readonly context: ParserContext;
	readonly readBodyRedirects: boolean;
}): NodeResult<CompoundCommandNode> {
	const syntax = currentToken(parserState).value;
	const closeWord =
		syntax === "if"
			? "fi"
			: syntax === "case"
				? "esac"
				: syntax === "foreach"
					? "end"
					: "done";

	if (
		syntax === "repeat" &&
		isWordStart(skipTrivia(advanceState(parserState)))
	) {
		const count = readWordNode(skipTrivia(advanceState(parserState)));

		if (!isWord(currentToken(skipCommandTerm(count.parserState)), "do")) {
			return parseShortRepeat({
				parserState,
				context,
				redirects: readBodyRedirects,
			});
		}
	}

	const result = parseCompoundWithin({
		parserState,
		context,
		redirects: readBodyRedirects,
		closeWord,
	});

	if (result.node.syntax.close !== null || result.parserState.control.stopped) {
		return result;
	}

	const boundary = findLineBoundary(
		parserState.input.tokens,
		parserState.index,
	);

	if (parserState.input.tokens[boundary]?.kind === "eof") {
		return result;
	}

	const at = parserState.input.tokens[boundary] ?? parserState.input.eof;
	const eof: Token = {
		...parserState.input.eof,
		range: { start: at.range.start, end: at.range.start },
	};
	const window = {
		...parserState,
		input: {
			...parserState.input,
			tokens: [...parserState.input.tokens.slice(0, boundary), eof],
			eof,
		},
	};
	const recovered = parseCompoundWithin({
		parserState: window,
		context,
		redirects: readBodyRedirects,
		closeWord,
	});

	return {
		node: recovered.node,
		parserState: {
			...recovered.parserState,
			input: {
				...recovered.parserState.input,
				tokens: parserState.input.tokens,
				eof: parserState.input.eof,
			},
			index: boundary,
		},
	};
}

function listFromCommand(command: CommandNode): ListNode {
	const range = command.range;

	return {
		kind: "list",
		range,
		items: [
			{
				kind: "listItem",
				range,
				terminator: null,
				sublist: {
					kind: "sublist",
					range,
					rest: [],
					first: {
						kind: "pipeline",
						range,
						prefix: { timing: null, modifier: null },
						first: command,
						rest: [],
					},
				},
			},
		],
	};
}

function parseShortRepeat({
	parserState,
	context,
	redirects,
}: {
	readonly parserState: ParseState;
	readonly context: ParserContext;
	readonly redirects: boolean;
}): NodeResult<CompoundCommandNode> {
	const keyword = currentToken(parserState);
	const count = readWordNode(skipTrivia(advanceState(parserState)));
	const result = context.parseCommand({
		parserState: skipTrivia(count.parserState),
		context,
		readBodyRedirects: false,
	});
	const post = redirects
		? readTrailingRedirects(result.parserState)
		: { parserState: result.parserState, redirects: [] };
	const tokens = tokenSlice({
		parserState: post.parserState,
		startIndex: parserState.index,
		endIndexExclusive: post.parserState.index,
	});

	const headerRange = rangeFromTokens(tokens, keyword.range);
	const range = enclosingRange(headerRange, [result.node, ...post.redirects]);

	return {
		node: {
			kind: "repeatCommand",
			range,
			syntax: {
				raw:
					range.end.offset === headerRange.end.offset
						? tokens.map((token) => token.value).join("")
						: textForRange(parserState.input.tokens, range),
				keyword: keyword.range,
				close: null,
				postBodyRedirects: post.redirects,
			},
			count: count.node,
			body: listFromCommand(result.node),
		},
		parserState: post.parserState,
	};
}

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

function parseCompoundWithin({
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
