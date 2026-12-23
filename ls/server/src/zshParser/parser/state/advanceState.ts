import type { ParseState } from "./types";

export function advanceState(parserState: ParseState, count = 1): ParseState {
	return {
		...parserState,
		index: Math.min(
			parserState.index + count,
			parserState.input.tokens.length - 1,
		),
	};
}
