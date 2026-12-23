import type { Token } from "../lexer";

export function isCommandBoundary(
	token: Pick<Token, "kind" | "metadata">,
): boolean {
	return (
		token.kind === "eof" ||
		token.kind === "newline" ||
		token.metadata.operatorKind === "semicolon" ||
		token.metadata.operatorKind === "background" ||
		token.metadata.operatorKind === "backgroundPipe" ||
		token.metadata.operatorKind === "backgroundBang" ||
		token.metadata.operatorKind === "andIf" ||
		token.metadata.operatorKind === "orIf" ||
		token.metadata.operatorKind === "pipe" ||
		token.metadata.operatorKind === "pipeErr" ||
		token.metadata.operatorKind === "rightBrace" ||
		token.metadata.operatorKind === "rightParen" ||
		token.metadata.operatorKind === "doubleSemicolon" ||
		token.metadata.operatorKind === "caseFallthrough" ||
		token.metadata.operatorKind === "caseContinue"
	);
}
