import type { Token } from "../../../lexer";
import type { ParseState } from "../../state";
import {
	addDiagnostic,
	advanceState,
	currentToken,
	skipTrivia,
} from "../../state";
import { startsProcessSubstitution } from "../../word/composite/token";

export function isWordStart(parserState: ParseState): boolean {
	return (
		currentToken(parserState).kind === "word" ||
		startsProcessSubstitution(parserState.input.tokens, parserState.index)
	);
}

export function isWord(token: Token, value: string): boolean {
	return (
		token.kind === "word" && !token.metadata.quoted && token.value === value
	);
}

export function endAt(...words: readonly string[]) {
	return (token: Token): boolean =>
		token.kind === "eof" || words.some((word) => isWord(token, word));
}

export { skipCommandTerm } from "../term";

export function takeKeyword(
	parserState: ParseState,
	value: string,
): {
	readonly token: Token | null;
	readonly parserState: ParseState;
} {
	const current = skipTrivia(parserState);
	const token = currentToken(current);

	if (isWord(token, value)) {
		return { token, parserState: advanceState(current) };
	}

	return {
		token: null,
		parserState: addDiagnostic({
			parserState: current,
			kind: "missingCompoundEnd",
			message: "Expected " + value,
			tokens: [token],
		}),
	};
}
