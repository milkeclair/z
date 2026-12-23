import type { WordNode } from "../../ast";
import type { Token } from "../../lexer";
import { createWordParts } from "./part";
import type { WordContext } from "./part/types";

export function createWordNode(
	token: Token,
	context: WordContext = {},
): WordNode {
	const { value: raw, range, metadata } = token;
	const quoting =
		metadata.operatorKind || metadata.hereDoc
			? { quoted: metadata.quoted, quoteKind: metadata.quoteKind }
			: metadata;

	return {
		kind: "word",
		range,
		raw,
		quoting,
		parts: createWordParts({
			...context,
			source: { text: raw, range },
			bounds: { start: 0, end: raw.length },
			expansions: {},
		}),
	};
}
