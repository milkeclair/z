import { again } from "../../../../util/again";
import { appendItems } from "../../../../util/appendItems";
import { collectArray } from "../../../../util/collectArray";
import { done } from "../../../../util/done";
import { loop } from "../../../../util/loop";
import type { WordNode } from "../../../ast";
import type { ParseState } from "../../state";
import { advanceState } from "../../state/advanceState";
import { currentToken } from "../../state/cursor";
import { addDiagnostic } from "../../state/diagnostic";
import { skipInlineTrivia } from "../../state/skipInlineTrivia";
import { skipTrivia } from "../../state/trivia";
import { readWordNode } from "../../word/composite";
import { headerAt } from "./headerAt";
import { isWord } from "./isWord";
import type { LoopHeader } from "./iteration";
import { isWordStart } from "./syntax";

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

export function readVariableHeader(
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
