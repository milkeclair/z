import { again, done, loop } from "../../../../util/loop";
import type { VariableReferenceNode } from "../../../ast";
import { delimitedEnd } from "../../../lexer/delimiter";
import { rangeWithinText } from "../../range";
import { createExpansionNode } from "../expansionNode";
import { createVariableName, isNameStart, readNameEnd } from "../variableName";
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
	if (parserState.text.charCodeAt(parserState.index) === 96) {
		const end =
			delimitedEnd({
				text: parserState.text.slice(0, parserState.end),
				start: parserState.index,
				kind: "backtick",
			}) ?? parserState.end;

		return {
			node: createExpansionNode({
				kind: "commandSubstitution",
				raw: parserState.text.slice(parserState.index, end),
				range: rangeWithinText({
					range: parserState.range,
					text: parserState.text,
					startOffset: parserState.index,
					endOffset: end,
				}),
				readBody: parserState.readBody,
			}),
			nextIndex: end,
		};
	} else if (
		parserState.quote === "none" &&
		["<", ">", "="].includes(parserState.text[parserState.index]) &&
		parserState.text[parserState.index + 1] === LeftParen &&
		(parserState.text[parserState.index] !== "=" ||
			parserState.index === parserState.start ||
			parserState.text[parserState.index - 1] === "=" ||
			parserState.processStarts?.has(parserState.index))
	) {
		const end =
			delimitedEnd({
				text: parserState.text.slice(0, parserState.end),
				start: parserState.index + 1,
				kind: "paren",
			}) ?? parserState.end;
		const raw = parserState.text.slice(parserState.index, end);
		const range = rangeWithinText({
			range: parserState.range,
			text: parserState.text,
			startOffset: parserState.index,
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
	} else if (parserState.text[parserState.index] !== Dollar) {
		return null;
	} else if (parserState.text[parserState.index + 1] === LeftBrace) {
		return readParameterExpansion(parserState);
	} else if (
		parserState.text[parserState.index + 1] === LeftParen &&
		parserState.text[parserState.index + 2] === LeftParen
	) {
		return readArithmeticExpansion(parserState);
	} else if (parserState.text[parserState.index + 1] === LeftParen) {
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
		text: parserState.text,
		index: parserState.index + Dollar.length,
		max: parserState.end,
		open: LeftBrace,
	});
	const end =
		closeIndex === null ? parserState.end : closeIndex + RightBrace.length;

	return {
		node: createExpansionNode({
			readBody: parserState.readBody,
			kind: "parameterExpansion",
			range: rangeWithinText({
				range: parserState.range,
				text: parserState.text,
				startOffset: parserState.index,
				endOffset: end,
			}),
			raw: parserState.text.slice(parserState.index, end),
		}),
		nextIndex: end,
	};
}

function readArithmeticExpansion(
	parserState: WordPartState,
): ExpansionReadResult {
	const end =
		delimitedEnd({
			text: parserState.text.slice(0, parserState.end),
			start: parserState.index + 1,
			kind: "arithmetic",
		}) ?? parserState.end;

	return {
		node: createExpansionNode({
			readBody: parserState.readBody,
			kind: "arithmeticExpansion",
			range: rangeWithinText({
				range: parserState.range,
				text: parserState.text,
				startOffset: parserState.index,
				endOffset: end,
			}),
			raw: parserState.text.slice(parserState.index, end),
		}),
		nextIndex: end,
	};
}

function readCommandSubstitution(
	parserState: WordPartState,
): ExpansionReadResult {
	const closeIndex = findMatchingCharacter({
		text: parserState.text,
		index: parserState.index + Dollar.length,
		max: parserState.end,
		open: LeftParen,
	});
	const end =
		closeIndex === null ? parserState.end : closeIndex + RightParen.length;

	return {
		node: createExpansionNode({
			readBody: parserState.readBody,
			kind: "commandSubstitution",
			range: rangeWithinText({
				range: parserState.range,
				text: parserState.text,
				startOffset: parserState.index,
				endOffset: end,
			}),
			raw: parserState.text.slice(parserState.index, end),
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
	const nameStart = parserState.index + Dollar.length;

	if (!isNameStart(parserState.text[nameStart] ?? Empty)) {
		return null;
	} else {
		const nameEnd = readNameEnd({
			value: parserState.text,
			index: nameStart + 1,
			max: parserState.end,
		});
		const name = createVariableName({
			value: parserState.text.slice(nameStart, nameEnd),
			range: rangeWithinText({
				range: parserState.range,
				text: parserState.text,
				startOffset: nameStart,
				endOffset: nameEnd,
			}),
		});

		return {
			node: {
				kind: "variableReference",
				range: rangeWithinText({
					range: parserState.range,
					text: parserState.text,
					startOffset: parserState.index,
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
	const parameterStart = parserState.index + Dollar.length;
	const end = specialParameterEnd({
		text: parserState.text,
		parameterStart,
		max: parserState.end,
	});

	if (end === null) {
		return null;
	} else {
		return {
			node: createExpansionNode({
				readBody: parserState.readBody,
				kind: "parameterExpansion",
				range: rangeWithinText({
					range: parserState.range,
					text: parserState.text,
					startOffset: parserState.index,
					endOffset: end,
				}),
				raw: parserState.text.slice(parserState.index, end),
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
