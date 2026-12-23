import { again } from "../../../../util/again";
import { done } from "../../../../util/done";
import { loop } from "../../../../util/loop";
import { delimitedEnd } from "../../../lexer/delimiter";

const regions = {
	"(": "patternParen",
	"'": "single",
	'"': "double",
	"`": "backtick",
} as const;

export function arithmeticSeparatorCount(text: string): number {
	const initial = { index: 0, count: 0 };

	return loop<typeof initial, number>(initial, (parserState) => {
		const { index, count } = parserState;

		if (index >= text.length) {
			return done(count);
		}

		const char = text[index];

		if (char === "\\") {
			return again({ index: index + 2, count });
		}

		if (char === "$" && (text[index + 1] === "(" || text[index + 1] === "{")) {
			const kind = substitutionKind(text, index);

			return again({
				index: delimitedEnd({ text, start: index + 1, kind }) ?? text.length,
				count,
			});
		}

		if (char === "(" || char === "'" || char === '"' || char === "`") {
			const kind = regions[char];

			return again({
				index: delimitedEnd({ text, start: index, kind }) ?? text.length,
				count,
			});
		}

		return again({ index: index + 1, count: count + (char === ";" ? 1 : 0) });
	});
}

function substitutionKind(text: string, index: number) {
	if (text[index + 1] === "{") {
		return "brace";
	}

	return text[index + 2] === "(" ? "arithmetic" : "paren";
}
