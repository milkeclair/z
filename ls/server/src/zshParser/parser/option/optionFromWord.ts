import type { OptionNode, WordNode } from "../../ast";
import { createOptionNode } from "./createOptionNode";

export function optionFromWord(
	word: Pick<WordNode, "range" | "raw">,
	value: WordNode | null,
): OptionNode {
	return createOptionNode({
		range: word.range,
		name: word.raw,
		value,
	});
}
