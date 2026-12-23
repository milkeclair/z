import { delimitedEnd } from "../../../lexer/delimiter";
import { rangeWithinText } from "../../rangeWithinText";
import { createExpansionNode } from "../expansionNode";
import type { ExpansionReadResult, WordPartState } from "./types";

export function readArithmeticExpansion(
	parserState: WordPartState,
): ExpansionReadResult {
	const end =
		delimitedEnd({
			text: parserState.source.text.slice(0, parserState.bounds.end),
			start: parserState.scan.index + 1,
			kind: "arithmetic",
		}) ?? parserState.bounds.end;

	return {
		node: createExpansionNode({
			readBody: parserState.readBody,
			kind: "arithmeticExpansion",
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
