import type { ParseState } from "../state";
import { currentToken } from "../state/cursor";
import { startsProcessSubstitution } from "../word/composite/startsProcessSubstitution";
import { startsFdRedirect } from "./startsFdRedirect";

export function isRedirectStart(parserState: ParseState): boolean {
	const token = currentToken(parserState);

	return (
		!startsProcessSubstitution(parserState.input.tokens, parserState.index) &&
		(token.metadata.operatorKind === "redirect" ||
			startsFdRedirect(parserState))
	);
}
