import { again } from "../../../util/again";
import { done } from "../../../util/done";
import { loop } from "../../../util/loop";
import type { ParseState } from "../state";
import { advanceState } from "../state/advanceState";
import { currentToken } from "../state/cursor";
import { skipTrivia } from "../state/trivia";

export function skipCommandTerm(parserState: ParseState): ParseState {
	return loop(skipTrivia(parserState), (current) => {
		const token = currentToken(current);

		return token.kind === "newline" ||
			token.metadata.operatorKind === "semicolon"
			? again(skipTrivia(advanceState(current)))
			: done(current);
	});
}
