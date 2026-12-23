import type { Token } from "../../../lexer";
import type { ParseState } from "../../state";
import { advanceState } from "../../state/advanceState";
import { currentToken } from "../../state/cursor";
import { addDiagnostic } from "../../state/diagnostic";
import { skipTrivia } from "../../state/trivia";
import { isWord } from "./isWord";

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
