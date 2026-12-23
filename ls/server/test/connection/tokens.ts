import { expect } from "vitest";
import { codeTokenTypes } from "../../src/serverCapability/semanticTokens";
import { appendItems } from "../../src/util/appendItems";
import { collectArray } from "../../src/util/collectArray";
import { numberRange } from "../../src/util/numberRange";
import { rawTokens } from "./semanticTokensFixture";
import { TOKEN_WIDTH } from "./tokenWidth";
import { TYPE_OFFSET } from "./typeOffset";

export function tokens(content: string) {
	const { document, result } = rawTokens(content);

	type Decoded = {
		readonly text: string;
		readonly type: string;
		readonly line: number;
		readonly start: number;
		readonly end: number;
	};

	return numberRange({
		start: 0,
		end: result.data.length,
		step: TOKEN_WIDTH,
	}).reduce(
		(previous, index) => {
			const line = previous.line + result.data[index];
			const character = result.data[index]
				? result.data[index + 1]
				: previous.character + result.data[index + 1];
			const length = result.data[index + 2];
			const last = previous.tokens.at(-1);

			expect(length).toBeGreaterThan(0);

			if (last?.line === line) {
				expect(character).toBeGreaterThanOrEqual(last.end);
			}

			return {
				line,
				character,
				tokens: appendItems(previous.tokens, {
					text: document.getText({
						start: { line, character },
						end: { line, character: character + length },
					}),
					type: codeTokenTypes[result.data[index + TYPE_OFFSET]],
					line,
					start: character,
					end: character + length,
				}),
			};
		},
		{ line: 0, character: 0, tokens: collectArray<Decoded>() },
	).tokens;
}
