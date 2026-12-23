import { skip } from "./skip";
import type { ParseState } from "./types";

export function skipContinuedTrivia(parserState: ParseState): ParseState {
	return skip({ parserState, comments: true, lines: true });
}
