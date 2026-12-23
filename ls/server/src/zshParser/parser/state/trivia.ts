import { skip } from "./skip";
import type { ParseState } from "./types";

export function skipTrivia(parserState: ParseState): ParseState {
	return skip({ parserState, comments: true, lines: false });
}
