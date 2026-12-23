import type { AssignNode, VariableValueNode, WordNode } from "../../../ast";
import { rangeWithinText } from "../../rangeWithinText";
import { readAssignmentSyntax } from "../../word/assignmentPrefix";
import { wordFromSlice } from "../../word/slice";
import { createVariableName } from "../../word/variableName";

export function assignmentFromWord(word: WordNode): AssignNode | null {
	const parts = readAssignmentSyntax(word.raw);

	if (!parts) {
		return null;
	} else {
		const name = createVariableName({
			value: word.raw.slice(parts.name.start, parts.name.end),
			range: rangeWithinText({
				range: word.range,
				text: word.raw,
				startOffset: parts.name.start,
				endOffset: parts.name.end,
			}),
		});
		const subscript = createSubscriptWord({
			word,
			start: parts.subscript.start,
			end: parts.subscript.end,
		});
		const value = createVariableValue({
			word,
			start: parts.value.start,
			end: parts.value.end,
		});

		return {
			kind: "assign",
			range: word.range,
			target: { name, subscript },
			operator: parts.operator,
			value,
		};
	}
}

function createSubscriptWord({
	word,
	start,
	end,
}: {
	readonly word: WordNode;
	readonly start: number | null;
	readonly end: number | null;
}): WordNode | null {
	if (start === null || end === null) {
		return null;
	} else {
		return wordFromSlice({
			word,
			start,
			end,
		});
	}
}

function createVariableValue({
	word,
	start,
	end,
}: {
	readonly word: WordNode;
	readonly start: number;
	readonly end: number;
}): VariableValueNode {
	const value = wordFromSlice({
		word,
		start,
		end,
	});

	return {
		kind: "variableValue",
		range: value.range,
		value,
	};
}
