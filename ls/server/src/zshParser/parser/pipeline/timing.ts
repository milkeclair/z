import type { PipelineTimingNode } from "../../ast";
import type { ParseState } from "../state";
import { advanceState } from "../state/advanceState";
import { currentToken } from "../state/cursor";
import { skipTrivia } from "../state/trivia";

const Time = "time";

type PipelineTimingResult = {
	readonly timing: PipelineTimingNode | null;
	readonly parserState: ParseState;
};

export function readPipelineTiming(
	parserState: ParseState,
): PipelineTimingResult {
	const current = skipTrivia(parserState);
	const token = currentToken(current);

	if (token.kind === "word" && !token.metadata.quoted && token.value === Time) {
		return {
			timing: {
				kind: "pipelineTiming",
				range: token.range,
			},
			parserState: advanceState(current),
		};
	} else {
		return {
			timing: null,
			parserState: current,
		};
	}
}
