import type { Token } from "../../lexer";
import type { ParseState } from "./types";

export function currentToken(parserState: ParseState): Token {
	return parserState.input.tokens[parserState.index] ?? parserState.input.eof;
}
