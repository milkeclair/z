import type { Token } from "../../lexer";
import type { ParseState } from "./types";

export function currentToken(
	parserState: Pick<ParseState, "input" | "index">,
): Token {
	return parserState.input.tokens[parserState.index] ?? parserState.input.eof;
}
