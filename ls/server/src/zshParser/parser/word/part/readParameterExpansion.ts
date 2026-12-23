import { rangeWithinText } from "../../rangeWithinText";
import { createExpansionNode } from "../expansionNode";
import { Dollar } from "./dollar";
import { findMatchingCharacter } from "./findMatchingCharacter";
import { LeftBrace } from "./leftBrace";
import type { ExpansionReadResult, WordPartState } from "./types";

const RightBrace = "}";

export function readParameterExpansion(
	parserState: WordPartState,
): ExpansionReadResult {
	const closeIndex = findMatchingCharacter({
		text: parserState.source.text,
		index: parserState.scan.index + Dollar.length,
		max: parserState.bounds.end,
		open: LeftBrace,
	});
	const end =
		closeIndex === null
			? parserState.bounds.end
			: closeIndex + RightBrace.length;

	return {
		node: createExpansionNode({
			readBody: parserState.readBody,
			kind: "parameterExpansion",
			range: rangeWithinText({
				range: parserState.source.range,
				text: parserState.source.text,
				startOffset: parserState.scan.index,
				endOffset: end,
			}),
			raw: parserState.source.text.slice(parserState.scan.index, end),
		}),
		nextIndex: end,
	};
}
