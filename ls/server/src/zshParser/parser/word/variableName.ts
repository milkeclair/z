import type { VariableNameNode } from "../../ast";
import type { SourceRange } from "../../lexer";

export function createVariableName({
	value,
	range,
}: {
	readonly value: string;
	readonly range: SourceRange;
}): VariableNameNode {
	return {
		kind: "variableName",
		range,
		value,
	};
}
