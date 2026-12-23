import { again, done, loop } from "../../../util/loop";
import { advanceState, currentToken } from "./cursor";
import type { ParseState } from "./types";

function skip(
	parserState: ParseState,
	comments: boolean,
	lines: boolean,
): ParseState {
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

export function skipTrivia(parserState: ParseState): ParseState {
	return skip(parserState, true, false);
}

export function skipInlineTrivia(parserState: ParseState): ParseState {
	return skip(parserState, false, false);
}

export function skipLineContinuingTrivia(parserState: ParseState): ParseState {
	return skip(parserState, true, true);
}
