import type { ListNode } from "../../../ast";
import type { Token } from "../../../lexer";
import type { ParseState } from "../../state";
import {
	addDiagnostic,
	advanceState,
	currentToken,
	skipTrivia,
} from "../../state";
import { isProcessSubstitutionStart } from "../../word/composite/token";

export function isWordStart(parserState: ParseState): boolean {
	return (
		currentToken(parserState).kind === "word" ||
		isProcessSubstitutionStart(parserState.tokens, parserState.index)
	);
}

export function isWord(token: Token, value: string): boolean {
	return token.kind === "word" && !token.quoted && token.value === value;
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

export function emptyList(parserState: ParseState): ListNode {
	const position = currentToken(parserState).range.start;

	return { kind: "list", range: { start: position, end: position }, items: [] };
}
