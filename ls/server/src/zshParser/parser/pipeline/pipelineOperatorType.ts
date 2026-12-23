import type { PipelineOperatorNode } from "../../ast";
import type { Token } from "../../lexer";

export function pipelineOperatorType(
	token: Token,
): PipelineOperatorNode["type"] | null {
	const type = token.metadata.operatorKind;

	if (type === "pipe" || type === "pipeErr") {
		return type;
	} else {
		return null;
	}
}
