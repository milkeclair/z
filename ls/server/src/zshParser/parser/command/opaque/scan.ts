import type { OperatorKind, Token } from "../../../lexer";
import { delimitedTokenEnd } from "../../delimitedTokenEnd";

export function findOperatorEnd({
	tokens,
	index,
	endOperatorKind,
}: {
	readonly tokens: readonly Token[];
	readonly index: number;
	readonly endOperatorKind: OperatorKind;
}): number | null {
	return delimitedTokenEnd({
		tokens,
		index: index - 1,
		kind: endOperatorKind === "conditionEnd" ? "condition" : "arithmetic",
	});
}
