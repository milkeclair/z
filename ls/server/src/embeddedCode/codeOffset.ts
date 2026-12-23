import { lowerBound } from "../util/search";
import type { CodeSourceMap } from "./sourceMap";

/** 元文書のカーソルを内側のUTF-16位置へ戻し、escapeの途中は編集対象から外す。 */
export function codeOffset(
	source: CodeSourceMap,
	offset: number,
): number | null {
	const relative = offset - source.word.range.start.offset;

	if (relative < source.start || relative > source.end) {
		return null;
	}

	const low = lowerBound(
		source.spans.length,
		(index) => source.spans[index].end <= relative,
	);
	const span = source.spans[low];

	if (span && span.start < relative && relative < span.end) {
		return null;
	}

	return low;
}
