import type { WordPartNode } from "../../../src/zshParser/ast";

export function partsRaw(parts: readonly WordPartNode[]): string {
	return parts.map(partRaw).join("");
}

function partRaw(part: WordPartNode): string {
	if (part.kind === "stringLiteral") {
		return part.value;
	} else if (part.kind === "variableReference") {
		return `${part.sigil}${part.name.value}`;
	} else {
		return part.raw;
	}
}
