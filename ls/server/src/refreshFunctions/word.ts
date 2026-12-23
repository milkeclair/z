import type { WordNode } from "../zshParser/ast";
import { hereDocDelimiter } from "../zshParser/lexer/delimiter/hereDocDelimiter";

export function literalWord(
	word: Pick<WordNode, "parts" | "raw">,
	end = word.raw.length,
): string | null {
	if (word.parts.some((part) => part.kind !== "stringLiteral")) {
		return null;
	}

	return hereDocDelimiter(word.raw.slice(0, end)).delimiter;
}
