import { again, done, loop } from "./loop";

export function textWhileEnd({
	text,
	start,
	predicate,
}: {
	readonly text: string;
	readonly start: number;
	readonly predicate: (char: string) => boolean;
}): number {
	return loop(start, (index) =>
		index < text.length && predicate(text[index])
			? again(index + 1)
			: done(index),
	);
}

export function horizontalWhitespaceEnd(text: string, start: number): number {
	return textWhileEnd({
		text,
		start,
		predicate: (char) => char === " " || char === "\t",
	});
}
