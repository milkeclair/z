import type { NestingState, NestingStep } from "./nesting";

export function enterNesting(parserState: NestingState): NestingStep {
	return parserState.depth >= parserState.limit
		? { kind: "limit", parserState }
		: {
				kind: "enter",
				parserState: { ...parserState, depth: parserState.depth + 1 },
			};
}
