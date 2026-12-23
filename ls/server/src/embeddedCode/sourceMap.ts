import type { WordNode } from "../zshParser/ast";
import type { DecodedLiteral, SourceSpan } from "./literal";
import { textLineStarts } from "./textLineStarts";

export type CodeSourceMap = {
	readonly word: WordNode;
	readonly spans: readonly SourceSpan[];
	readonly lineStarts: readonly number[];
	readonly start: number;
	readonly end: number;
};

/** 入れ子の位置対応を元の単語内のオフセットへ平坦化し、変換関数の再帰的な連鎖を避ける。 */
export function createSourceMap({
	word,
	literal,
	parent,
}: {
	readonly word: WordNode;
	readonly literal: DecodedLiteral;
	readonly parent?: CodeSourceMap;
}): CodeSourceMap {
	if (parent) {
		const spans = literal.spans.map((span) => {
			const start = word.range.start.offset + span.start;
			const end = word.range.start.offset + span.end;

			return {
				start: parent.spans[start]?.start ?? parent.end,
				end: parent.spans[end - 1]?.end ?? parent.end,
			};
		});
		const end =
			parent.spans[word.range.start.offset + literal.end]?.start ?? parent.end;

		return {
			word: parent.word,
			lineStarts: parent.lineStarts,
			spans,
			start: spans[0]?.start ?? end,
			end,
		};
	}

	const lineStarts = textLineStarts(word.raw);

	return {
		word,
		lineStarts,
		spans: literal.spans,
		start: literal.spans[0]?.start ?? literal.end,
		end: literal.end,
	};
}
