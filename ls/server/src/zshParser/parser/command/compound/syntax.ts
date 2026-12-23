import type { ParseState } from "../../state";
import { currentToken } from "../../state/cursor";
import { startsProcessSubstitution } from "../../word/composite/startsProcessSubstitution";

export function isWordStart(parserState: ParseState): boolean {
	return (
		currentToken(parserState).kind === "word" ||
		startsProcessSubstitution(parserState.input.tokens, parserState.index)
	);
}
