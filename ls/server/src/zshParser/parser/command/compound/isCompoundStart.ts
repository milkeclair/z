import type { Token } from "../../../lexer";

const reserved = [
	"if",
	"while",
	"until",
	"for",
	"select",
	"foreach",
	"repeat",
	"case",
];

export function isCompoundStart(token: Token): boolean {
	return (
		token.kind === "word" &&
		!token.metadata.quoted &&
		reserved.includes(token.value)
	);
}
