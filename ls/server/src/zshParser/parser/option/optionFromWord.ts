import type { OptionNode, WordNode } from "../../ast";
import { createOptionNode } from "./createOptionNode";

export function optionFromWord(
	word: WordNode,
	value: WordNode | null,
): OptionNode {
	return createOptionNode({
		range: word.range,
		name: word.raw,
		value,
	});
}
