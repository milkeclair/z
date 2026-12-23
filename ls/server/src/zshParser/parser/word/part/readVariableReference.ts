import type { VariableReferenceNode } from "../../../ast";
import { rangeWithinText } from "../../rangeWithinText";
import { isNameStart } from "../isNameStart";
import { readNameEnd } from "../readNameEnd";
import { createVariableName } from "../variableName";
import { Dollar } from "./dollar";
import { Empty } from "./empty";
import type { ExpansionReadResult, WordPartState } from "./types";

export function readVariableReference(
	parserState: WordPartState,
): ExpansionReadResult | null {
	const nameStart = parserState.scan.index + Dollar.length;

	if (!isNameStart(parserState.source.text[nameStart] ?? Empty)) {
		return null;
	} else {
		const nameEnd = readNameEnd({
			value: parserState.source.text,
			index: nameStart + 1,
			max: parserState.bounds.end,
		});
		const name = createVariableName({
			value: parserState.source.text.slice(nameStart, nameEnd),
			range: rangeWithinText({
				range: parserState.source.range,
				text: parserState.source.text,
				startOffset: nameStart,
				endOffset: nameEnd,
			}),
		});

		return {
			node: {
				kind: "variableReference",
				range: rangeWithinText({
					range: parserState.source.range,
					text: parserState.source.text,
					startOffset: parserState.scan.index,
					endOffset: nameEnd,
				}),
				sigil: "$",
				name,
			} satisfies VariableReferenceNode,
			nextIndex: nameEnd,
		};
	}
}
