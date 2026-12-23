import { appendItems, collectArray } from "../../../../util/collections";
import { again, done, loop } from "../../../../util/loop";
import type { StringLiteralNode, WordPartNode } from "../../../ast";
import { rangeWithinText } from "../../range";
import { readExpansion } from "./expansion";
import type { WordPartState, WordSegment } from "./types";

export type { WordSegment } from "./types";
export { wordSegmentFromToken } from "./types";

export function createWordParts(segment: WordSegment): readonly WordPartNode[] {
	const initial: WordPartState = {
		...segment,
		index: segment.start,
		literalStart: segment.start,
		quote: "none",
		parts: collectArray(),
	};

	const parserState = loop(initial, (current) =>
		current.index < current.end ? again(readWordPart(current)) : done(current),
	);

	return appendLiteralIfNeeded(parserState);
}

function readWordPart(parserState: WordPartState): WordPartState {
	const literalEnd = parserState.literalEnds?.get(parserState.index);

	if (literalEnd !== undefined) {
		return { ...parserState, index: Math.min(literalEnd, parserState.end) };
	}

	const char = parserState.text[parserState.index];

	if (isEscape(parserState)) {
		return {
			...parserState,
			index: Math.min(parserState.index + 2, parserState.end),
		};
	} else if (
		parserState.quote === "single" ||
		parserState.quote === "dollarSingle"
	) {
		return {
			...parserState,
			index: parserState.index + 1,
			quote: char === "'" ? "none" : parserState.quote,
		};
	} else if (char === '"') {
		return {
			...parserState,
			index: parserState.index + 1,
			quote: parserState.quote === "double" ? "none" : "double",
		};
	} else if (parserState.quote === "none" && char === "'") {
		return { ...parserState, index: parserState.index + 1, quote: "single" };
	} else if (
		parserState.quote === "none" &&
		parserState.text.startsWith("$'", parserState.index)
	) {
		return {
			...parserState,
			index: parserState.index + 2,
			quote: "dollarSingle",
		};
	} else {
		return readExpansionPart(parserState);
	}
}

function readExpansionPart(parserState: WordPartState): WordPartState {
	const expansion = readExpansion(parserState);

	if (expansion) {
		return {
			...parserState,
			index: expansion.nextIndex,
			literalStart: expansion.nextIndex,
			parts: appendItems(
				appendLiteralBeforeExpansion(parserState),
				expansion.node,
			),
		};
	} else {
		return { ...parserState, index: parserState.index + 1 };
	}
}

function isEscape(parserState: WordPartState): boolean {
	if (
		parserState.text[parserState.index] !== "\\" ||
		parserState.quote === "single"
	) {
		return false;
	} else if (parserState.quote === "double") {
		const next = parserState.text[parserState.index + 1];

		return (
			next === "$" ||
			next === "`" ||
			next === '"' ||
			next === "\\" ||
			next === "\n"
		);
	} else {
		return true;
	}
}

function appendLiteralIfNeeded(
	parserState: WordPartState,
): ReadonlyArray<WordPartNode> {
	if (
		parserState.literalStart < parserState.index ||
		parserState.parts.length === 0
	) {
		return appendItems(
			parserState.parts,
			createStringLiteralNode({
				...parserState,
				start: parserState.literalStart,
				end: parserState.index,
			}),
		);
	} else {
		return parserState.parts;
	}
}

function appendLiteralBeforeExpansion(
	parserState: WordPartState,
): ReadonlyArray<WordPartNode> {
	if (parserState.literalStart < parserState.index) {
		return appendItems(
			parserState.parts,
			createStringLiteralNode({
				...parserState,
				start: parserState.literalStart,
				end: parserState.index,
			}),
		);
	} else {
		return parserState.parts;
	}
}

function createStringLiteralNode(segment: WordSegment): StringLiteralNode {
	return {
		kind: "stringLiteral",
		range: rangeWithinText(
			segment.range,
			segment.text,
			segment.start,
			segment.end,
		),
		value: segment.text.slice(segment.start, segment.end),
	};
}
