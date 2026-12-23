import type { Token } from "../../../lexer";

const FunctionKeyword = "function";

export function isFunctionKeyword(token: Token): boolean {
	return (
		token.kind === "word" &&
		!token.metadata.quoted &&
		token.value === FunctionKeyword
	);
}
