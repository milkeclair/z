import type { SourceRange, Token } from "../../lexer";

export function tokensInRange(
	tokens: readonly Token[],
	range: SourceRange,
): readonly Token[] {
	return tokens.filter((token) => overlapsToken(range, token));
}

function overlapsToken(
	range: SourceRange,
	token: Pick<Token, "range">,
): boolean {
	return (
		range.start.offset < token.range.end.offset &&
		token.range.start.offset < range.end.offset
	);
}
