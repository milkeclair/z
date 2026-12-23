import type { Token } from "../../lexer";
import type { ParseState } from "./types";

export function tokenSlice({
	parserState,
	startIndex,
	endIndexExclusive,
}: {
	readonly parserState: Pick<ParseState, "input">;
	readonly startIndex: number;
	readonly endIndexExclusive: number;
}): readonly Token[] {
	return parserState.input.tokens.slice(startIndex, endIndexExclusive);
}
