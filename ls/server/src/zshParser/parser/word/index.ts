import type { WordNode } from "../../ast";
import type { Token } from "../../lexer";
import { rangeWithinText } from "../range";
import type { WordSegment } from "./part";
import { createWordParts, tokenSegment } from "./part";
import type { WordContext } from "./part/types";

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
	const raw = segment.source.text.slice(
		segment.bounds.start,
		segment.bounds.end,
	);

	return {
		kind: "word",
		range: rangeWithinText({
			range: segment.source.range,
			text: segment.source.text,
			startOffset: segment.bounds.start,
			endOffset: segment.bounds.end,
		}),
		raw,
		quoting: {
			quoted: segment.source.quoted,
			quoteKind: segment.source.quoteKind,
		},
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
