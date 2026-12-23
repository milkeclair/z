import { again, done, loop } from "../../../util/loop";
import type { ParseState } from "../state";
import { advanceState, currentToken, skipTrivia } from "../state";

export function skipCommandTerm(parserState: ParseState): ParseState {
	return loop(skipTrivia(parserState), (current) => {
		const token = currentToken(current);

		return token.kind === "newline" ||
			token.metadata.operatorKind === "semicolon"
			? again(skipTrivia(advanceState(current)))
			: done(current);
	});
}
