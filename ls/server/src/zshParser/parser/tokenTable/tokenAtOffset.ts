import type { Token } from "../../lexer";

export function tokenAtOffset(
	tokens: readonly Token[],
	offset: number,
): Token | null {
	return (
		tokens.find(
			(token) =>
				token.range.start.offset <= offset && offset < token.range.end.offset,
		) ?? null
	);
}
