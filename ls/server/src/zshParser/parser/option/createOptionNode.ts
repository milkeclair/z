import type { OptionNode, WordNode } from "../../ast";
import type { SourceRange } from "../../lexer";

type OptionNodeInput = {
	readonly range: SourceRange;
	readonly name: string;
	readonly value: WordNode | null;
};

export function createOptionNode({
	range,
	name,
	value,
}: OptionNodeInput): OptionNode {
	return {
		kind: "option",
		range,
		name,
		value,
	};
}
