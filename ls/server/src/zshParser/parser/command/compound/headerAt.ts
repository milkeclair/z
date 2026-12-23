import type { ParseState } from "../../state";
import type { LoopHeader } from "./iteration";

export function headerAt(parserState: ParseState): LoopHeader {
	return {
		parserState,
		variables: [],
		words: null,
		arithmetic: null,
		count: null,
	};
}
