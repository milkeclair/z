import type { WordNode } from "../../ast";
import type { Token } from "../../lexer";
import { rangeWithinText } from "../range";
import type { WordSegment } from "./part";
import { createWordParts, tokenSegment } from "./part";
import type { WordContext } from "./part/types";

export type { AssignmentSyntax } from "./assignmentPrefix";
export { isAssignmentPrefix, readAssignmentSyntax } from "./assignmentPrefix";
export { wordFromSlice } from "./slice";
export { createVariableName, isVariableName } from "./variableName";

export function createWordNode(
	token: Token,
	context: WordContext = {},
): WordNode {
	return wordFromToken({
		token,
		...context,
		start: 0,
		end: token.value.length,
	});
}

function wordFromToken({
	token,
	start,
	end,
	...context
}: WordContext & {
	readonly token: Token;
	readonly start: number;
	readonly end: number;
}): WordNode {
	return wordFromText({
		...createTokenSegment({ token, start, end }),
		...context,
	});
}

function wordFromText(segment: WordSegment): WordNode {
	const raw = segment.text.slice(segment.start, segment.end);

	return {
		kind: "word",
		range: rangeWithinText({
			range: segment.range,
			text: segment.text,
			startOffset: segment.start,
			endOffset: segment.end,
		}),
		raw,
		quoted: segment.quoted,
		quoteKind: segment.quoteKind,
		parts: createWordParts(segment),
	};
}

function createTokenSegment({
	token,
	start,
	end,
}: {
	readonly token: Token;
	readonly start: number;
	readonly end: number;
}): WordSegment {
	return tokenSegment({
		token,
		start,
		end,
	});
}
