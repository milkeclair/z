export type NestingState = {
	readonly depth: number;
	readonly limit: number;
};

export type NestingStep =
	| {
			readonly kind: "enter";
			readonly parserState: NestingState;
	  }
	| {
			readonly kind: "limit";
			readonly parserState: NestingState;
	  };

export const DefaultNestingLimit = 64;

export function enterNesting(parserState: NestingState): NestingStep {
	return parserState.depth >= parserState.limit
		? { kind: "limit", parserState }
		: {
				kind: "enter",
				parserState: { ...parserState, depth: parserState.depth + 1 },
			};
}
