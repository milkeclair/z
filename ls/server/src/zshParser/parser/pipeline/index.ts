import { again } from "../../../util/again";
import { appendItems } from "../../../util/appendItems";
import { collectArray } from "../../../util/collectArray";
import { done } from "../../../util/done";
import { loop } from "../../../util/loop";
import type { PipelineNode } from "../../ast";
import { parseCommand } from "../command";
import type { ParserContext } from "../context";
import { enclosingRange } from "../enclosingRange";
import { rangeFromTokens } from "../rangeFromTokens";
import type { NodeResult, ParseState } from "../state";
import { advanceState } from "../state/advanceState";
import { currentToken } from "../state/cursor";
import { skipContinuedTrivia } from "../state/skipContinuedTrivia";
import { tokenSlice } from "../state/tokenSlice";
import { skipTrivia } from "../state/trivia";
import { readPipelineModifier } from "./modifier";
import { createPipelineOperator } from "./operator";
import { pipelineOperatorType } from "./pipelineOperatorType";
import { readPipelineTiming } from "./timing";

type PipelineRestResult = {
	readonly rest: PipelineNode["rest"];
	readonly parserState: ParseState;
};

export function parsePipeline({
	parserState,
	context,
}: {
	readonly parserState: ParseState;
	readonly context: ParserContext;
}): NodeResult<PipelineNode> {
	const startState = skipTrivia(parserState);
	const startIndex = startState.index;
	const timing = readPipelineTiming(startState);
	const modifier = readPipelineModifier(timing.parserState);
	const command = parseCommand({
		parserState: modifier.parserState,
		context,
	});

	const rest = readPipelineRest({
		parserState: command.parserState,
		context,
		rest: [],
	});
	const tokens = tokenSlice({
		parserState: rest.parserState,
		startIndex,
		endIndexExclusive: rest.parserState.index,
	});

	return {
		node: {
			kind: "pipeline",
			range: enclosingRange(rangeFromTokens(tokens, command.node.range), [
				command.node,
				...rest.rest.map((item) => item.command),
			]),
			prefix: { timing: timing.timing, modifier: modifier.modifier },
			first: command.node,
			rest: rest.rest,
		},
		parserState: rest.parserState,
	};
}

function readPipelineRest({
	parserState,
	context,
	rest,
}: {
	readonly parserState: ParseState;
	readonly context: ParserContext;
	readonly rest: PipelineNode["rest"];
}): PipelineRestResult {
	const initial = {
		current: skipTrivia(parserState),
		collected: collectArray<PipelineNode["rest"][number]>(rest),
	};

	return loop<typeof initial, PipelineRestResult>(
		initial,
		({ current, collected }) => {
			const token = currentToken(current);
			const type = pipelineOperatorType(token);

			if (current.control.stopped || !type) {
				return done({ rest: collected, parserState: current });
			}

			const parsed = parseCommand({
				parserState: skipContinuedTrivia(advanceState(current)),
				context,
			});

			return again({
				current: skipTrivia(parsed.parserState),
				collected: appendItems(collected, {
					operator: createPipelineOperator(token, type),
					command: parsed.node,
				}),
			});
		},
	);
}
