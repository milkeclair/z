import type { LogicalOperatorNode } from "../../ast";
import type { Token } from "../../lexer";

export function createLogicalOperator(
	token: Pick<Token, "range">,
	type: LogicalOperatorNode["type"],
): LogicalOperatorNode {
	return {
		kind: "logicalOperator",
		range: token.range,
		type,
	};
}
