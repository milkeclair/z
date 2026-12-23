import type { Token } from "../token";
import type { ReadResult } from "./reader/result";
import type { TokenReadResult } from "./step";

export function singleToken(result: ReadResult<Token>): TokenReadResult {
	return {
		cursor: result.cursor,
		value: { tokens: [result.value], diagnostics: [] },
	};
}
