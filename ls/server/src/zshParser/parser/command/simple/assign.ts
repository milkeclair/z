import type { AssignNode, VariableValueNode, WordNode } from "../../../ast";
import { rangeWithinText } from "../../range";
import {
	createVariableName,
	readAssignmentSyntax,
	wordFromSlice,
} from "../../word";

export function assignmentFromWord(word: WordNode): AssignNode | null {
	const parts = readAssignmentSyntax(word.raw);

	if (!parts) {
		return null;
	} else {
		const name = createVariableName({
			value: word.raw.slice(parts.nameStart, parts.nameEnd),
			range: rangeWithinText({
				range: word.range,
				text: word.raw,
				startOffset: parts.nameStart,
				endOffset: parts.nameEnd,
			}),
		});
		const subscript = createSubscriptWord({
			word,
			start: parts.subscriptStart,
			end: parts.subscriptEnd,
		});
		const value = createVariableValue({
			word,
			start: parts.valueStart,
			end: parts.valueEnd,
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
