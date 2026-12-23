import { again } from "../util/again";
import { appendItems } from "../util/appendItems";
import { collectArray } from "../util/collectArray";
import { done } from "../util/done";
import { loop } from "../util/loop";
import { replaceItem } from "../util/replaceItem";
import type { SourceRange } from "../zshParser/lexer";
import type { SourceSpan } from "./literal";
import type { CodeSourceMap } from "./sourceMap";
import { sourcePosition } from "./sourcePosition";

/** 引用の接続部分を含めず、元文書で連続する断片へ分割する。 */
export function codeRanges({
	source,
	range,
	maxRanges = Number.POSITIVE_INFINITY,
}: {
	readonly source: CodeSourceMap;
	readonly range: SourceRange;
	readonly maxRanges?: number;
}): readonly SourceRange[] {
	if (maxRanges <= 0) {
		return [];
	}

	const initial = {
		index: range.start.offset,
		spans: collectArray<SourceSpan>(),
	};
	const spans = loop<typeof initial, ReadonlyArray<SourceSpan>>(
		initial,
		(progress) => {
			const span = source.spans[progress.index];

			if (progress.index >= range.end.offset || !span) {
				return done(progress.spans);
			}

			const last = progress.spans.at(-1);

			if (last && span.start <= last.end) {
				return again({
					index: progress.index + 1,
					spans: replaceItem({
						values: progress.spans,
						index: -1,
						value: {
							...last,
							end: Math.max(last.end, span.end),
						},
					}),
				});
			}

			return progress.spans.length >= maxRanges
				? done(progress.spans)
				: again({
						index: progress.index + 1,
						spans: appendItems(progress.spans, {
							start: span.start,
							end: span.end,
						}),
					});
		},
	);

	return spans.map((span) => ({
		start: sourcePosition(source, span.start),
		end: sourcePosition(source, span.end),
	}));
}
