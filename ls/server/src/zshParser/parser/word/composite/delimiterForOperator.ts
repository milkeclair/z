import type { Token } from "../../../lexer";
import type { DelimiterKind } from "../../../lexer/delimiter";

export function delimiterForOperator(
	kind: Token["metadata"]["operatorKind"],
): DelimiterKind {
	switch (kind) {
		case "leftBrace":
			return "brace";
		case "arithmeticStart":
			return "arithmetic";
		default:
			return "paren";
	}
}
