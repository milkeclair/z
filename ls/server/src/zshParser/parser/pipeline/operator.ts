import type { PipelineOperatorNode } from "../../ast";
import type { Token } from "../../lexer";

export function createPipelineOperator(
	token: Token,
	type: PipelineOperatorNode["type"],
): PipelineOperatorNode {
	return {
		kind: "pipelineOperator",
		range: token.range,
		type,
	};
}
