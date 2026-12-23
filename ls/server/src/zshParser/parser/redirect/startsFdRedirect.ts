import { areAdjacentTokens } from "../areAdjacentTokens";
import type { ParseState } from "../state";
import { advanceState } from "../state/advanceState";
import { currentToken } from "../state/cursor";
import { isDigits } from "./isDigits";

export function startsFdRedirect(parserState: ParseState): boolean {
	const token = currentToken(parserState);
	const next = currentToken(advanceState(parserState));

	return (
		token.kind === "word" &&
		isDigits(token.value) &&
		next.metadata.operatorKind === "redirect" &&
		areAdjacentTokens(token, next)
	);
}
