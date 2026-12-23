import { delimitedEnd } from "../../../lexer/delimiter";
import { rangeWithinText } from "../../rangeWithinText";
import { createExpansionNode } from "../expansionNode";
import { Dollar } from "./dollar";
import { findMatchingCharacter } from "./findMatchingCharacter";
import { LeftBrace } from "./leftBrace";
import { readArithmeticExpansion } from "./readArithmeticExpansion";
import { readParameterExpansion } from "./readParameterExpansion";
import { readSpecialParameter } from "./readSpecialParameter";
import { readVariableReference } from "./readVariableReference";
import type { ExpansionReadResult, WordPartState } from "./types";

const LeftParen = "(";

const RightParen = ")";

function substitutionDirection(raw: string) {
	if (raw[0] === "<") {
		return "input";
	}

	return raw[0] === ">" ? "output" : "file";
}

export function readExpansion(
	parserState: WordPartState,
): ExpansionReadResult | null {
	if (parserState.source.text[parserState.scan.index] === "`") {
		return backtickExpansion(parserState);
	} else if (
		parserState.scan.quote === "none" &&
		["<", ">", "="].includes(parserState.source.text[parserState.scan.index]) &&
		parserState.source.text[parserState.scan.index + 1] === LeftParen &&
		(parserState.source.text[parserState.scan.index] !== "=" ||
			parserState.scan.index === parserState.bounds.start ||
			parserState.source.text[parserState.scan.index - 1] === "=" ||
			parserState.expansions.processStarts?.has(parserState.scan.index))
	) {
		return processExpansion(parserState);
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

function backtickExpansion(parserState: WordPartState): ExpansionReadResult {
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
}

function processExpansion(parserState: WordPartState): ExpansionReadResult {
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
			direction: substitutionDirection(raw),
			body: parserState.readBody?.(raw, range) ?? null,
		},
		nextIndex: end,
	};
}
