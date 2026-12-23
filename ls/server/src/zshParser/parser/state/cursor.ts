import type { Token } from "../../lexer";
import type { ParseState } from "./types";

export function currentToken(parserState: ParseState): Token {
	return parserState.tokens[parserState.index] ?? parserState.eof;
}

export function advanceState(parserState: ParseState, count = 1): ParseState {
	return {
		...parserState,
		index: Math.min(parserState.index + count, parserState.tokens.length - 1),
	};
}

export function tokenSlice({
	parserState,
	startIndex,
	endIndexExclusive,
}: {
	readonly parserState: ParseState;
	readonly startIndex: number;
	readonly endIndexExclusive: number;
}): readonly Token[] {
	return parserState.tokens.slice(startIndex, endIndexExclusive);
}
