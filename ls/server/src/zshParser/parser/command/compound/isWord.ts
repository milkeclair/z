import type { Token } from "../../../lexer";

export function isWord(token: Token, value: string): boolean {
	return (
		token.kind === "word" && !token.metadata.quoted && token.value === value
	);
}
