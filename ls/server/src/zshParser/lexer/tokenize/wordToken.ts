import type { TokenReader, TokenReadResult } from "./step";

export function wordToken(
	result: ReturnType<TokenReader["word"]>,
): TokenReadResult {
	return {
		cursor: result.cursor,
		value: {
			tokens: [result.value.token],
			diagnostics: result.value.diagnostics,
		},
	};
}
