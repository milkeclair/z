import { lowerBound } from "../util/search";
import type { SourcePosition } from "../zshParser/lexer";

/** キャッシュした行頭から、復号済みコードの位置を返す。 */
export function textPosition(
	starts: readonly number[],
	offset: number,
): SourcePosition {
	const line = Math.max(
		0,
		lowerBound(starts.length, (index) => starts[index] <= offset) - 1,
	);

	return { offset, line, character: offset - starts[line] };
}
