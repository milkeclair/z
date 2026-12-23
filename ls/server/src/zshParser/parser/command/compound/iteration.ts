import { again } from "../../../../util/again";
import { appendItems } from "../../../../util/appendItems";
import { collectArray } from "../../../../util/collectArray";
import { done } from "../../../../util/done";
import { loop } from "../../../../util/loop";
import type { ArithmeticExpansionNode, WordNode } from "../../../ast";
import { delimitedEnd } from "../../../lexer/delimiter";
import type { ParserContext } from "../../context";
import { rangeFromTokens } from "../../rangeFromTokens";
import type { NodeResult, ParseState } from "../../state";
import { advanceState } from "../../state/advanceState";
import { currentToken } from "../../state/cursor";
import { addDiagnostic } from "../../state/diagnostic";
import { skipInlineTrivia } from "../../state/skipInlineTrivia";
import { tokenSlice } from "../../state/tokenSlice";
import { skipTrivia } from "../../state/trivia";
import { readWordNode } from "../../word/composite";
import { findLineBoundary } from "../opaque/findLineBoundary";
import { findOperatorEnd } from "../opaque/scan";
import { skipCommandTerm } from "../term";
import { endAt } from "./endAt";
import { isWord } from "./isWord";
import { isWordStart } from "./syntax";
import { takeKeyword } from "./takeKeyword";
import type { CompoundContents } from "./types";

type LoopHeader = {
	readonly parserState: ParseState;
	readonly variables: readonly WordNode[];
	readonly words: readonly WordNode[] | null;
	readonly arithmetic: ArithmeticExpansionNode | null;
	readonly count: WordNode | null;
};

function headerAt(parserState: ParseState): LoopHeader {
	return {
		parserState,
		variables: [],
		words: null,
		arithmetic: null,
		count: null,
	};
}

function readRepeatHeader(parserState: ParseState): LoopHeader {
	if (isWordStart(parserState)) {
		const count = readWordNode(parserState);

		return { ...headerAt(count.parserState), count: count.node };
	}

	return headerAt(
		addDiagnostic({
			parserState,
			kind: "unexpectedToken",
			message: "Expected repeat count",
			tokens: [currentToken(parserState)],
		}),
	);
}

function readArithmeticHeader(parserState: ParseState): LoopHeader {
	const start = parserState.index;
	const end = findOperatorEnd({
		tokens: parserState.input.tokens,
		index: parserState.index + 1,
		endOperatorKind: "arithmeticEnd",
	});
	const diagnosed =
		end === null
			? addDiagnostic({
					parserState,
					kind: "missingArithmeticEnd",
					message: "Missing arithmetic for closing delimiter",
					tokens: [currentToken(parserState)],
				})
			: parserState;
	const current = {
		...diagnosed,
		index:
			end === null
				? findLineBoundary(parserState.input.tokens, parserState.index + 1)
				: end + 1,
	};
	const tokens = tokenSlice({
		parserState: current,
		startIndex: start,
		endIndexExclusive: current.index,
	});

	const arithmetic: ArithmeticExpansionNode = {
		kind: "arithmeticExpansion",
		range: rangeFromTokens(tokens),
		raw: tokens.map((token) => token.value).join(""),
	};
	const invalid =
		end !== null && arithmeticSeparatorCount(arithmetic.raw.slice(2, -2)) !== 2;

	return {
		...headerAt(
			invalid
				? addDiagnostic({
						parserState: current,
						kind: "unexpectedToken",
						message: "Arithmetic for requires two clause separators",
						tokens,
					})
				: current,
		),
		arithmetic,
	};
}

function readVariables(parserState: ParseState): {
	readonly parserState: ParseState;
	readonly variables: readonly WordNode[];
} {
	const initial = { current: parserState, names: collectArray<WordNode>() };

	return loop<
		typeof initial,
		{
			readonly parserState: ParseState;
			readonly variables: readonly WordNode[];
		}
	>(initial, (progress) => {
		const token = currentToken(progress.current);

		if (
			token.kind !== "word" ||
			(!(progress.names.length === 0) &&
				(isWord(token, "in") || isWord(token, "do")))
		) {
			return done({ parserState: progress.current, variables: progress.names });
		}

		const word = readWordNode(progress.current);

		return again({
			current: skipInlineTrivia(word.parserState),
			names: appendItems(progress.names, word.node),
		});
	});
}

function readValues(parserState: ParseState): {
	readonly parserState: ParseState;
	readonly words: readonly WordNode[];
} {
	const initial = { current: parserState, words: collectArray<WordNode>() };

	return loop<
		typeof initial,
		{
			readonly parserState: ParseState;
			readonly words: readonly WordNode[];
		}
	>(initial, (progress) => {
		const token = currentToken(progress.current);

		if (
			token.kind === "eof" ||
			token.kind === "newline" ||
			token.metadata.operatorKind === "semicolon" ||
			token.metadata.operatorKind === "rightParen"
		) {
			return done({ parserState: progress.current, words: progress.words });
		}

		const word = isWordStart(progress.current)
			? readWordNode(progress.current)
			: null;

		return again({
			current: word
				? skipInlineTrivia(word.parserState)
				: advanceState(progress.current),
			words: word ? appendItems(progress.words, word.node) : progress.words,
		});
	});
}

function readVariableHeader(
	parserState: ParseState,
	syntax: string,
): LoopHeader {
	const variables = readVariables(parserState);
	const current =
		variables.variables.length === 0
			? addDiagnostic({
					parserState: variables.parserState,
					kind: "unexpectedToken",
					message: "Expected loop variable after " + syntax,
					tokens: [currentToken(variables.parserState)],
				})
			: variables.parserState;
	const token = currentToken(current);
	const base = { ...headerAt(current), variables: variables.variables };

	if (
		!isWord(token, "in") &&
		token.metadata.operatorKind !== "leftParen" &&
		syntax !== "foreach"
	) {
		return base;
	}

	const values = readValues(skipTrivia(advanceState(current)));
	const next =
		token.metadata.operatorKind === "leftParen" &&
		currentToken(values.parserState).metadata.operatorKind === "rightParen"
			? advanceState(values.parserState)
			: values.parserState;

	return { ...base, parserState: next, words: values.words };
}

export function readIterationBody({
	parserState,
	context,
	syntax,
	closeWord,
}: {
	readonly parserState: ParseState;
	readonly context: ParserContext;
	readonly syntax: string;
	readonly closeWord: string;
}): NodeResult<CompoundContents> {
	const current = skipTrivia(parserState);
	const header =
		syntax === "repeat"
			? readRepeatHeader(current)
			: currentToken(current).metadata.operatorKind === "arithmeticStart"
				? readArithmeticHeader(current)
				: readVariableHeader(current, syntax);
	const terms = skipCommandTerm(header.parserState);
	const ready =
		syntax === "foreach" ? terms : takeKeyword(terms, "do").parserState;
	const body = context.parseNestedList(ready, endAt(closeWord));

	if (syntax !== "for" && syntax !== "select" && syntax !== "foreach") {
		return {
			node: { kind: "repeatCommand", count: header.count, body: body.node },
			parserState: body.parserState,
		};
	}

	const kind =
		syntax === "for"
			? "forCommand"
			: syntax === "select"
				? "selectCommand"
				: "foreachCommand";

	return {
		node: {
			kind,
			header: {
				variables: header.variables,
				words: header.words,
				arithmetic: header.arithmetic,
			},
			body: body.node,
		},
		parserState: body.parserState,
	};
}

function arithmeticSeparatorCount(text: string): number {
	const initial = { index: 0, count: 0 };

	return loop<typeof initial, number>(initial, (parserState) => {
		const { index, count } = parserState;

		if (index >= text.length) {
			return done(count);
		}

		const char = text[index];

		if (char === "\\") {
			return again({ index: index + 2, count });
		}

		if (char === "$" && (text[index + 1] === "(" || text[index + 1] === "{")) {
			const kind =
				text[index + 1] === "{"
					? "brace"
					: text[index + 2] === "("
						? "arithmetic"
						: "paren";

			return again({
				index: delimitedEnd({ text, start: index + 1, kind }) ?? text.length,
				count,
			});
		}

		if (char === "(" || char === "'" || char === '"' || text[index] === "`") {
			const kind =
				char === "("
					? "patternParen"
					: char === "'"
						? "single"
						: char === '"'
							? "double"
							: "backtick";

			return again({
				index: delimitedEnd({ text, start: index, kind }) ?? text.length,
				count,
			});
		}

		return again({ index: index + 1, count: count + (char === ";" ? 1 : 0) });
	});
}
