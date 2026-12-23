import { again } from "../../../../util/again";
import { done } from "../../../../util/done";
import { loop } from "../../../../util/loop";
import type { VariableReferenceNode } from "../../../ast";
import { delimitedEnd } from "../../../lexer/delimiter";
import { rangeWithinText } from "../../rangeWithinText";
import { createExpansionNode } from "../expansionNode";
import { isNameStart } from "../isNameStart";
import { readNameEnd } from "../readNameEnd";
import { createVariableName } from "../variableName";
import type { ExpansionReadResult, WordPartState } from "./types";

const Empty = "";

const Dollar = "$";

const LeftBrace = "{";

const RightBrace = "}";

const LeftParen = "(";

const RightParen = ")";

const Hash = "#";

const SpecialParameterChars = new Set(["@", "*", "?", "!", "$", "-"]);

export function readExpansion(
	parserState: WordPartState,
): ExpansionReadResult | null {
	if (parserState.source.text[parserState.scan.index] === "`") {
		const end =
			delimitedEnd({
				text: parserState.source.text.slice(0, parserState.bounds.end),
				start: parserState.scan.index,
				kind: "backtick",
			}) ?? parserState.bounds.end;

		return {
			node: createExpansionNode({
				kind: "commandSubstitution",
				raw: parserState.source.text.slice(parserState.scan.index, end),
				range: rangeWithinText({
					range: parserState.source.range,
					text: parserState.source.text,
					startOffset: parserState.scan.index,
					endOffset: end,
				}),
				readBody: parserState.readBody,
			}),
			nextIndex: end,
		};
	} else if (
		parserState.scan.quote === "none" &&
		["<", ">", "="].includes(parserState.source.text[parserState.scan.index]) &&
		parserState.source.text[parserState.scan.index + 1] === LeftParen &&
		(parserState.source.text[parserState.scan.index] !== "=" ||
			parserState.scan.index === parserState.bounds.start ||
			parserState.source.text[parserState.scan.index - 1] === "=" ||
			parserState.expansions.processStarts?.has(parserState.scan.index))
	) {
		const end =
			delimitedEnd({
				text: parserState.source.text.slice(0, parserState.bounds.end),
				start: parserState.scan.index + 1,
				kind: "paren",
			}) ?? parserState.bounds.end;
		const raw = parserState.source.text.slice(parserState.scan.index, end);
		const range = rangeWithinText({
			range: parserState.source.range,
			text: parserState.source.text,
			startOffset: parserState.scan.index,
			endOffset: end,
		});

		return {
			node: {
				kind: "processSubstitution",
				raw,
				range,
				direction:
					raw[0] === "<" ? "input" : raw[0] === ">" ? "output" : "file",
				body: parserState.readBody?.(raw, range) ?? null,
			},
			nextIndex: end,
		};
	} else if (parserState.source.text[parserState.scan.index] !== Dollar) {
		return null;
	} else if (
		parserState.source.text[parserState.scan.index + 1] === LeftBrace
	) {
		return readParameterExpansion(parserState);
	} else if (
		parserState.source.text[parserState.scan.index + 1] === LeftParen &&
		parserState.source.text[parserState.scan.index + 2] === LeftParen
	) {
		return readArithmeticExpansion(parserState);
	} else if (
		parserState.source.text[parserState.scan.index + 1] === LeftParen
	) {
		return readCommandSubstitution(parserState);
	} else {
		return (
			readSpecialParameter(parserState) ?? readVariableReference(parserState)
		);
	}
}

function readParameterExpansion(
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

function readArithmeticExpansion(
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

function readCommandSubstitution(
	parserState: WordPartState,
): ExpansionReadResult {
	const closeIndex = findMatchingCharacter({
		text: parserState.source.text,
		index: parserState.scan.index + Dollar.length,
		max: parserState.bounds.end,
		open: LeftParen,
	});
	const end =
		closeIndex === null
			? parserState.bounds.end
			: closeIndex + RightParen.length;

	return {
		node: createExpansionNode({
			readBody: parserState.readBody,
			kind: "commandSubstitution",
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

function findMatchingCharacter({
	text,
	index,
	max,
	open,
}: {
	readonly text: string;
	readonly index: number;
	readonly max: number;
	readonly open: string;
}): number | null {
	const kind = open === LeftBrace ? "brace" : "paren";
	const end = delimitedEnd({ text: text.slice(0, max), start: index, kind });

	return end === null ? null : end - 1;
}

function readVariableReference(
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

function readSpecialParameter(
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
