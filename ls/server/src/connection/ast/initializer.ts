import type { WordNode } from "../../zshParser/ast";

export function initializer(word: WordNode): string | null {
	const expansions = word.parts.filter(
		(part) =>
			part.kind === "variableReference" || part.kind === "parameterExpansion",
	);

	if (expansions.length !== 1) {
		return null;
	}

	const expansion = expansions[0];
	const start = expansion.range.start.offset - word.range.start.offset;
	const end = expansion.range.end.offset - word.range.start.offset;
	const before = word.raw.slice(0, start);
	const after = word.raw.slice(end);

	const suffix =
		before === '"' && after.endsWith('"') ? after.slice(0, -1) : after;

	if (
		!(before === "" || before === '"') ||
		(suffix !== "" &&
			!(
				expansion.kind === "variableReference" &&
				suffix.startsWith("[") &&
				suffix.endsWith("]")
			))
	) {
		return null;
	}

	if (before === '"' && !after.endsWith('"')) {
		return null;
	}

	return expansion.kind === "parameterExpansion"
		? expansion.raw
		: "$" + expansion.name.value + suffix;
}
