import { again } from "../../../../util/again";
import { appendItems } from "../../../../util/appendItems";
import { collectArray } from "../../../../util/collectArray";
import { done } from "../../../../util/done";
import { loop } from "../../../../util/loop";
import type { WordPartNode } from "../../../ast";
import { createStringLiteral } from "./createStringLiteral";
import { readWordPart } from "./readWordPart";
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
