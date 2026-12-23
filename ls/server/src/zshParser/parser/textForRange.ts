import { takeWhile } from "../../util/takeWhile";
import type { SourceRange, Token } from "../lexer";

export function textForRange(
	tokens: readonly Token[],
	range: SourceRange,
): string {
	return takeWhile(
		Iterator.from(tokens).filter(
			(token) => token.range.end.offset > range.start.offset,
		),
		(token) => token.range.start.offset < range.end.offset,
	)
		.map((token) =>
			token.value.slice(
				Math.max(0, range.start.offset - token.range.start.offset),
				Math.min(
					token.value.length,
					range.end.offset - token.range.start.offset,
				),
			),
		)
		.toArray()
		.join("");
}
