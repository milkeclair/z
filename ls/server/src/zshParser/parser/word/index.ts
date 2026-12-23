import type { WordNode } from "../../ast";
import type { Token } from "../../lexer";
import { rangeWithinText } from "../rangeWithinText";
import { createWordParts, type WordSegment } from "./part";
import { tokenSegment, type WordContext } from "./part/types";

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
