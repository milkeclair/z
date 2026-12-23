import { again } from "../../../util/again";
import { done } from "../../../util/done";
import { loop } from "../../../util/loop";
import { advanceState } from "./advanceState";
import { currentToken } from "./cursor";
import type { ParseState } from "./types";

export function skip({
	parserState,
	comments,
	lines,
}: {
	readonly parserState: ParseState;
	readonly comments: boolean;
	readonly lines: boolean;
}): ParseState {
	return loop(parserState, (current) => {
		const token = currentToken(current);
		const trivia =
			token.kind === "whitespace" ||
			token.kind === "continuation" ||
			(comments &&
				(token.kind === "comment" ||
					token.kind === "hereDocBody" ||
					token.kind === "hereDocEnd")) ||
			(lines && token.kind === "newline");

		return trivia ? again(advanceState(current)) : done(current);
	});
}
