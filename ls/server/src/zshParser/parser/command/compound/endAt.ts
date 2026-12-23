import type { Token } from "../../../lexer";
import { isWord } from "./isWord";

export function endAt(...words: readonly string[]) {
	return (token: Token): boolean =>
		token.kind === "eof" || words.some((word) => isWord(token, word));
}
