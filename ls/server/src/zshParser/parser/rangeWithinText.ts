import { numberRange } from "../../util/numberRange";
import type { SourcePosition, SourceRange } from "../lexer";

const Empty = "";

const LineFeed = "\n";

const CarriageReturn = "\r";

export function rangeWithinText({
	range,
	text,
	startOffset,
	endOffset,
}: {
	readonly range: SourceRange;
	readonly text: string;
	readonly startOffset: number;
	readonly endOffset: number;
}): SourceRange {
	return {
		start: positionAfterText({
			position: range.start,
			text: text.slice(0, startOffset),
		}),
		end: positionAfterText({
			position: range.start,
			text: text.slice(0, endOffset),
		}),
	};
}

function positionAfterText({
	position,
	text,
}: {
	readonly position: SourcePosition;
	readonly text: string;
}): SourcePosition {
	return numberRange({ start: 0, end: text.length }).reduce(
		(current, index) => {
			const char = text[index] ?? Empty;
			const nextChar = text[index + 1] ?? Empty;
			const newLine =
				char === LineFeed || (char === CarriageReturn && nextChar !== LineFeed);

			return {
				offset: current.offset + 1,
				line: newLine ? current.line + 1 : current.line,
				character: newLine ? 0 : current.character + 1,
			};
		},
		position,
	);
}
