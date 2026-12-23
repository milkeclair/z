import { again } from "../../../util/again";
import { appendItems } from "../../../util/appendItems";
import { collectArray } from "../../../util/collectArray";
import { done } from "../../../util/done";
import { loop } from "../../../util/loop";
import type { StringLiteralNode, WordNode, WordPartNode } from "../../ast";
import type { SourceRange } from "../../lexer";
import { rangeWithinText } from "../rangeWithinText";

export function wordFromSlice({
	word,
	start,
	end,
}: {
	readonly word: WordNode;
	readonly start: number;
	readonly end: number;
}): WordNode {
	const parts = sliceWordParts({
		parts: word.parts,
		index: 0,
		rawOffset: 0,
		start,
		end,
		collected: [],
	});
	const raw = parts.map(rawPartText).join("");

	return {
		kind: "word",
		range:
			wordPartsRange(parts) ??
			rangeWithinText({
				range: word.range,
				text: word.raw,
				startOffset: start,
				endOffset: end,
			}),
		raw,
		quoting: { quoted: word.quoting.quoted, quoteKind: word.quoting.quoteKind },
		parts,
	};
}

function sliceWordParts({
	parts,
	index,
	rawOffset,
	start,
	end,
	collected,
}: {
	readonly parts: readonly WordPartNode[];
	readonly index: number;
	readonly rawOffset: number;
	readonly start: number;
	readonly end: number;
	readonly collected: readonly WordPartNode[];
}): readonly WordPartNode[] {
	const initial = { index, offset: rawOffset, parts: collectArray(collected) };

	return loop<typeof initial, readonly WordPartNode[]>(initial, (current) => {
		const part = parts[current.index];

		if (!part || current.offset >= end) {
			return done(current.parts);
		}

		const length = rawPartText(part).length;
		const sliced = sliceWordPart({
			part,
			start: Math.max(start, current.offset) - current.offset,
			end: Math.min(end, current.offset + length) - current.offset,
		});

		return again({
			index: current.index + 1,
			offset: current.offset + length,
			parts: sliced ? appendItems(current.parts, sliced) : current.parts,
		});
	});
}

function sliceWordPart({
	part,
	start,
	end,
}: {
	readonly part: WordPartNode;
	readonly start: number;
	readonly end: number;
}): WordPartNode | null {
	const raw = rawPartText(part);

	if (end <= start) {
		return null;
	} else if (start === 0 && end === raw.length) {
		return part;
	} else if (part.kind === "stringLiteral") {
		return {
			kind: "stringLiteral",
			range: rangeWithinText({
				range: part.range,
				text: part.value,
				startOffset: start,
				endOffset: end,
			}),
			value: part.value.slice(start, end),
		};
	} else {
		return {
			kind: "stringLiteral",
			range: rangeWithinText({
				range: part.range,
				text: raw,
				startOffset: start,
				endOffset: end,
			}),
			value: raw.slice(start, end),
		} satisfies StringLiteralNode;
	}
}

function wordPartsRange(parts: readonly WordPartNode[]): SourceRange | null {
	const first = parts[0];
	const last = parts[parts.length - 1];

	if (!first || !last) {
		return null;
	} else {
		return {
			start: first.range.start,
			end: last.range.end,
		};
	}
}

function rawPartText(part: WordPartNode): string {
	if (part.kind === "stringLiteral") {
		return part.value;
	} else if (part.kind === "variableReference") {
		return `${part.sigil}${part.name.value}`;
	} else {
		return part.raw;
	}
}
