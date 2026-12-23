import type { CompoundCommandNode } from "../../../ast";
import type { Token } from "../../../lexer";
import type { ParserContext } from "../../context";
import type { NodeResult, ParseState } from "../../state";
import { advanceState } from "../../state/advanceState";
import { currentToken } from "../../state/cursor";
import { skipTrivia } from "../../state/trivia";
import { readWordNode } from "../../word/composite";
import { findLineBoundary } from "../opaque/findLineBoundary";
import { skipCommandTerm } from "../term";
import { isWord } from "./isWord";
import { parseCompoundWithin } from "./parseCompoundWithin";
import { parseShortRepeat } from "./parseShortRepeat";
import { isWordStart } from "./syntax";

function closingKeyword(syntax: string) {
	switch (syntax) {
		case "if":
			return "fi";
		case "case":
			return "esac";
		case "foreach":
			return "end";
		default:
			return "done";
	}
}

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
	const closeWord = closingKeyword(syntax);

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

	return recoverCompound({
		parserState,
		result,
		context,
		readBodyRedirects,
		closeWord,
	});
}

type CompoundRecovery = {
	readonly parserState: ParseState;
	readonly result: NodeResult<CompoundCommandNode>;
	readonly context: ParserContext;
	readonly readBodyRedirects: boolean;
	readonly closeWord: string;
};

function recoverCompound({
	parserState,
	result,
	context,
	readBodyRedirects,
	closeWord,
}: CompoundRecovery): NodeResult<CompoundCommandNode> {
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
