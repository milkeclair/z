import { again } from "../../../../util/again";
import { appendItems } from "../../../../util/appendItems";
import { collectArray } from "../../../../util/collectArray";
import { done } from "../../../../util/done";
import { loop } from "../../../../util/loop";
import type { StringLiteralNode, WordPartNode } from "../../../ast";
import { rangeWithinText } from "../../rangeWithinText";
import { readExpansion } from "./expansion";
import type { WordPartState, WordSegment } from "./types";

export type { WordSegment } from "./types";

export function createWordParts(segment: WordSegment): readonly WordPartNode[] {
	const initial: WordPartState = {
		...segment,
		scan: {
			index: segment.bounds.start,
			literalStart: segment.bounds.start,
			quote: "none",
			parts: collectArray(),
		},
	};

	const parserState = loop(initial, (current) =>
		current.scan.index < current.bounds.end
			? again(readWordPart(current))
			: done(current),
	);

	return appendPendingLiteral(parserState);
}

function readWordPart(parserState: WordPartState): WordPartState {
	const literalEnd = parserState.expansions.literalEnds?.get(
		parserState.scan.index,
	);

	if (literalEnd !== undefined) {
		return {
			...parserState,
			scan: {
				...parserState.scan,
				index: Math.min(literalEnd, parserState.bounds.end),
			},
		};
	}

	const char = parserState.source.text[parserState.scan.index];

	if (isEscape(parserState)) {
		return {
			...parserState,
			scan: {
				...parserState.scan,
				index: Math.min(parserState.scan.index + 2, parserState.bounds.end),
			},
		};
	} else if (
		parserState.scan.quote === "single" ||
		parserState.scan.quote === "dollarSingle"
	) {
		return {
			...parserState,
			scan: {
				...parserState.scan,
				index: parserState.scan.index + 1,
				quote: char === "'" ? "none" : parserState.scan.quote,
			},
		};
	} else if (char === '"') {
		return {
			...parserState,
			scan: {
				...parserState.scan,
				index: parserState.scan.index + 1,
				quote: parserState.scan.quote === "double" ? "none" : "double",
			},
		};
	} else if (parserState.scan.quote === "none" && char === "'") {
		return {
			...parserState,
			scan: {
				...parserState.scan,
				index: parserState.scan.index + 1,
				quote: "single",
			},
		};
	} else if (
		parserState.scan.quote === "none" &&
		parserState.source.text.startsWith("$'", parserState.scan.index)
	) {
		return {
			...parserState,
			scan: {
				...parserState.scan,
				index: parserState.scan.index + 2,
				quote: "dollarSingle",
			},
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
			scan: {
				...parserState.scan,
				index: expansion.nextIndex,
				literalStart: expansion.nextIndex,
				parts: appendItems(appendLeadingLiteral(parserState), expansion.node),
			},
		};
	} else {
		return {
			...parserState,
			scan: { ...parserState.scan, index: parserState.scan.index + 1 },
		};
	}
}

function isEscape(
	parserState: Pick<WordPartState, "source" | "scan">,
): boolean {
	if (
		parserState.source.text[parserState.scan.index] !== "\\" ||
		parserState.scan.quote === "single"
	) {
		return false;
	} else if (parserState.scan.quote === "double") {
		const next = parserState.source.text[parserState.scan.index + 1];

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

function appendPendingLiteral(
	parserState: WordPartState,
): ReadonlyArray<WordPartNode> {
	if (
		parserState.scan.literalStart < parserState.scan.index ||
		parserState.scan.parts.length === 0
	) {
		return appendItems(
			parserState.scan.parts,
			createStringLiteral({
				...parserState,
				bounds: {
					start: parserState.scan.literalStart,
					end: parserState.scan.index,
				},
			}),
		);
	} else {
		return parserState.scan.parts;
	}
}

function appendLeadingLiteral(
	parserState: WordPartState,
): ReadonlyArray<WordPartNode> {
	if (parserState.scan.literalStart < parserState.scan.index) {
		return appendItems(
			parserState.scan.parts,
			createStringLiteral({
				...parserState,
				bounds: {
					start: parserState.scan.literalStart,
					end: parserState.scan.index,
				},
			}),
		);
	} else {
		return parserState.scan.parts;
	}
}

function createStringLiteral(segment: WordSegment): StringLiteralNode {
	return {
		kind: "stringLiteral",
		range: rangeWithinText({
			range: segment.source.range,
			text: segment.source.text,
			startOffset: segment.bounds.start,
			endOffset: segment.bounds.end,
		}),
		value: segment.source.text.slice(segment.bounds.start, segment.bounds.end),
	};
}
