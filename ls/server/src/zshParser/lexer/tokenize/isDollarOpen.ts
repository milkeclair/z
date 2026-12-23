import type { LexicalContext } from "./context";

export function isDollarOpen(
	context: Pick<LexicalContext, "previous">,
	offset: number,
): boolean {
	const previous = context.previous;

	return (
		previous?.kind === "word" &&
		previous.value.endsWith("$") &&
		previous.range.end.offset === offset
	);
}
