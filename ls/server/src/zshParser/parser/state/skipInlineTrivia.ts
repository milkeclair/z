import { skip } from "./skip";
import type { ParseState } from "./types";

export function skipInlineTrivia(parserState: ParseState): ParseState {
	return skip({ parserState, comments: false, lines: false });
}
