import { numberRange } from "../../../src/util/numberRange";
import type { SourcePosition, SourceRange } from "../../../src/zshParser/lexer";

export function rangeValidator(source: string) {
	const lines = [
		0,
		...numberRange({ start: 0, end: source.length })
			.filter(
				(index) =>
					source[index] === "\n" ||
					(source[index] === "\r" && source[index + 1] !== "\n"),
			)
			.map((index) => index + 1),
	];

	function validPosition(position: SourcePosition): boolean {
		if (
			!Number.isSafeInteger(position.offset) ||
			position.offset < 0 ||
			position.offset > source.length
		) {
			return false;
		}

		const upper = (low: number, high: number): number => {
			if (low >= high) {
				return low;
			}

			const middle = Math.floor((low + high) / 2);

			return lines[middle] <= position.offset
				? upper(middle + 1, high)
				: upper(low, middle);
		};
		const line = upper(0, lines.length) - 1;

		return (
			position.line === line &&
			position.character === position.offset - lines[line]
		);
	}

	function validRange(range: SourceRange): boolean {
		return (
			validPosition(range.start) &&
			validPosition(range.end) &&
			range.start.offset <= range.end.offset
		);
	}

	return validRange;
}
