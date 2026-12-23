import type { OptionNode, WordNode } from "../../ast";
import type { SourceRange, Token } from "../../lexer";
import { createOptionNode } from "./createOptionNode";

export function optionFromToken(
	token: Token,
	value: WordNode | null,
): OptionNode {
	return createOptionNode({
		range: optionRange(token, value),
		name: token.value,
		value,
	});
}

function optionRange(
	token: Pick<Token, "range">,
	value: WordNode | null,
): SourceRange {
	if (value) {
		return {
			start: token.range.start,
			end: value.range.end,
		};
	} else {
		return token.range;
	}
}
