import type { StringLiteralNode } from "../../../ast";
import { rangeWithinText } from "../../rangeWithinText";
import type { WordSegment } from "./types";

export function createStringLiteral(segment: WordSegment): StringLiteralNode {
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
