import type { Token } from "../lexer";

export function areAdjacentTokens(
	left: Pick<Token, "range">,
	right: Pick<Token, "range">,
): boolean {
	return left.range.end.offset === right.range.start.offset;
}
