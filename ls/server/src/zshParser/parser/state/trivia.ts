import { again, done, loop } from "../../../util/loop";
import { advanceState, currentToken } from "./cursor";
import type { ParseState } from "./types";

function skip({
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

export function skipTrivia(parserState: ParseState): ParseState {
	return skip({ parserState, comments: true, lines: false });
}

export function skipInlineTrivia(parserState: ParseState): ParseState {
	return skip({ parserState, comments: false, lines: false });
}

export function skipContinuedTrivia(parserState: ParseState): ParseState {
	return skip({ parserState, comments: true, lines: true });
}
