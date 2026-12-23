import type { LogicalOperatorNode } from "../../ast";
import type { Token } from "../../lexer";

export function createLogicalOperator(
	token: Token,
	type: LogicalOperatorNode["type"],
): LogicalOperatorNode {
	return {
		kind: "logicalOperator",
		range: token.range,
		type,
	};
}
