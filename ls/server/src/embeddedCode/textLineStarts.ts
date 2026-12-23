import { numberRange } from "../util/numberRange";

/** CRLFを一つの改行として扱い、UTF-16位置の逆引き用に行頭を保存する。 */
export function textLineStarts(text: string): readonly number[] {
	return [
		0,
		...numberRange({ start: 0, end: text.length })
			.filter(
				(index) =>
					text[index] === "\n" ||
					(text[index] === "\r" && text[index + 1] !== "\n"),
			)
			.map((index) => index + 1),
	];
}
