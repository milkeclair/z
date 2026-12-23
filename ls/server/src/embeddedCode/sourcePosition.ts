import type { SourcePosition } from "../zshParser/lexer";
import type { CodeSourceMap } from "./sourceMap";
import { textPosition } from "./textPosition";

/** 元の記述内のオフセットを、物理的なUTF-16の位置へ変換する。 */
export function sourcePosition(
	source: Pick<CodeSourceMap, "lineStarts" | "word">,
	offset: number,
): SourcePosition {
	const local = textPosition(source.lineStarts, offset);

	return {
		offset: source.word.range.start.offset + offset,
		line: source.word.range.start.line + local.line,
		character:
			local.line === 0
				? source.word.range.start.character + local.character
				: local.character,
	};
}
