import { addValue } from "../../../../util/addValue";
import { makeMap } from "../../../../util/makeMap";
import { makeSet } from "../../../../util/makeSet";
import { setEntry } from "../../../../util/setEntry";
import type { WordNode } from "../../../ast";
import type { QuoteKind, Token } from "../../../lexer";
import { rangeFromTokens } from "../../rangeFromTokens";
import { createWordParts } from "../part";
import type { WordContext } from "../part/types";

export function createCompositeWord(
	tokens: readonly Token[],
	context: WordContext = {},
): WordNode {
	const raw = tokens.map((token) => token.value).join("");
	const offsets = tokens.reduce(
		(previous, token) => {
			const end = previous.offset + token.value.length;

			return {
				offset: end,
				literalEnds:
					token.kind === "comment" ||
					token.kind === "hereDocBody" ||
					token.kind === "hereDocEnd"
						? setEntry({
								map: previous.literalEnds,
								key: previous.offset,
								value: end,
							})
						: previous.literalEnds,
				processStarts:
					token.kind === "word" && token.value === "="
						? addValue(previous.processStarts, previous.offset)
						: previous.processStarts,
			};
		},
		{
			offset: 0,
			literalEnds: makeMap<number, number>(),
			processStarts: makeSet<number>(),
		},
	);
	const literalEnds = new Map(offsets.literalEnds);
	const processStarts = new Set(offsets.processStarts);

	return {
		kind: "word",
		range: rangeFromTokens(tokens),
		raw,
		quoting: {
			quoted: tokens.some((token) => token.metadata.quoted),
			quoteKind: compositeQuoteKind(tokens),
		},
		parts: createWordParts({
			expansions: { literalEnds, processStarts },
			...context,
			source: {
				text: raw,
				range: rangeFromTokens(tokens),
				quoted: tokens.some((token) => token.metadata.quoted),
				quoteKind: compositeQuoteKind(tokens),
			},
			bounds: { start: 0, end: raw.length },
		}),
	};
}

function compositeQuoteKind(tokens: readonly Token[]): QuoteKind {
	const quoted = tokens.filter((token) => token.metadata.quoteKind !== "none");
	const first = quoted[0];

	if (!first) {
		return "none";
	} else if (
		quoted.every(
			(token) => token.metadata.quoteKind === first.metadata.quoteKind,
		)
	) {
		return first.metadata.quoteKind;
	} else {
		return "mixed";
	}
}
