import type { LogicalOperatorNode } from "../../ast";
import type { Token } from "../../lexer";

export function logicalOperatorType(
	token: Pick<Token, "metadata">,
): LogicalOperatorNode["type"] | null {
	const type = token.metadata.operatorKind;

	if (type === "andIf" || type === "orIf") {
		return type;
	} else {
		return null;
	}
}
