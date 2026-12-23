import { again } from "../../../../util/again";
import { done } from "../../../../util/done";
import { loop } from "../../../../util/loop";
import { rangeWithinText } from "../../rangeWithinText";
import { createExpansionNode } from "../expansionNode";
import { isNameStart } from "../isNameStart";
import { readNameEnd } from "../readNameEnd";
import { Dollar } from "./dollar";
import { Empty } from "./empty";
import type { ExpansionReadResult, WordPartState } from "./types";

const Hash = "#";

const SpecialParameterChars = new Set(["@", "*", "?", "!", "$", "-"]);

export function readSpecialParameter(
	parserState: WordPartState,
): ExpansionReadResult | null {
	const parameterStart = parserState.scan.index + Dollar.length;
	const end = specialParameterEnd({
		text: parserState.source.text,
		parameterStart,
		max: parserState.bounds.end,
	});

	if (end === null) {
		return null;
	} else {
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
}

function specialParameterEnd({
	text,
	parameterStart,
	max,
}: {
	readonly text: string;
	readonly parameterStart: number;
	readonly max: number;
}): number | null {
	const char = text[parameterStart] ?? Empty;

	if (parameterStart >= max) {
		return null;
	} else if (isAsciiDigit(char)) {
		return readDigitsEnd({
			text,
			index: parameterStart + 1,
			max,
		});
	} else if (char === Hash) {
		return hashParameterEnd({
			text,
			parameterStart,
			max,
		});
	} else if (SpecialParameterChars.has(char)) {
		return parameterStart + 1;
	} else {
		return null;
	}
}

function hashParameterEnd({
	text,
	parameterStart,
	max,
}: {
	readonly text: string;
	readonly parameterStart: number;
	readonly max: number;
}): number {
	const afterHash = parameterStart + Hash.length;
	const next = text[afterHash] ?? Empty;

	if (isNameStart(next)) {
		return readNameEnd({
			value: text,
			index: afterHash + 1,
			max,
		});
	} else if (isAsciiDigit(next)) {
		return readDigitsEnd({
			text,
			index: afterHash + 1,
			max,
		});
	} else {
		return afterHash;
	}
}

function readDigitsEnd({
	text,
	index,
	max,
}: {
	readonly text: string;
	readonly index: number;
	readonly max: number;
}): number {
	return loop(index, (cursor) =>
		cursor < max && isAsciiDigit(text[cursor] ?? Empty)
			? again(cursor + 1)
			: done(cursor),
	);
}

function isAsciiDigit(char: string): boolean {
	return char >= "0" && char <= "9";
}
