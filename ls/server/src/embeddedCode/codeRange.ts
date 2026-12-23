import type { SourceRange } from "../zshParser/lexer";
import type { CodeSourceMap } from "./sourceMap";
import { sourcePosition } from "./sourcePosition";

/** 長さ0のEOF診断も含め、復号後の範囲を元の記述位置へ変換する。 */
export function codeRange(
	source: CodeSourceMap,
	range: SourceRange,
): SourceRange {
	const start = source.spans[range.start.offset]?.start ?? source.end;
	const end =
		range.end.offset > range.start.offset
			? (source.spans[range.end.offset - 1]?.end ?? source.end)
			: start;

	return {
		start: sourcePosition(source, start),
		end: sourcePosition(source, end),
	};
}
