import type { LexicalContext } from "./context";

export function isProcessOpen(
	context: Pick<LexicalContext, "previous">,
	offset: number,
): boolean {
	const previous = context.previous;

	return Boolean(
		previous &&
			previous.range.end.offset === offset &&
			((previous.metadata.operatorKind === "redirect" &&
				(previous.value === "<" || previous.value === ">")) ||
				(previous.kind === "word" &&
					(previous.value === "=" || previous.value.endsWith("==")))),
	);
}
