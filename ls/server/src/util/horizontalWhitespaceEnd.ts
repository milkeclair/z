import { textWhileEnd } from "./text";

export function horizontalWhitespaceEnd(text: string, start: number): number {
	return textWhileEnd({
		text,
		start,
		predicate: (char) => char === " " || char === "\t",
	});
}
