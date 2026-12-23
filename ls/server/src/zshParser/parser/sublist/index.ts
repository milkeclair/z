import { again } from "../../../util/again";
import { appendItems } from "../../../util/appendItems";
import { collectArray } from "../../../util/collectArray";
import { done } from "../../../util/done";
import { loop } from "../../../util/loop";
import type { SublistContinuation, SublistNode } from "../../ast";
import type { ParserContext } from "../context";
import { enclosingRange } from "../enclosingRange";
import { parsePipeline } from "../pipeline";
import { rangeFromTokens } from "../rangeFromTokens";
import type { NodeResult, ParseState } from "../state";
import { advanceState } from "../state/advanceState";
import { currentToken } from "../state/cursor";
import { skipContinuedTrivia } from "../state/skipContinuedTrivia";
import { tokenSlice } from "../state/tokenSlice";
import { skipTrivia } from "../state/trivia";
import { logicalOperatorType } from "./logicalOperatorType";
import { createLogicalOperator } from "./operator";

type SublistRestResult = {
	readonly rest: readonly SublistContinuation[];
	readonly parserState: ParseState;
};

export function parseSublist({
	parserState,
	context,
}: {
	readonly parserState: ParseState;
	readonly context: ParserContext;
}): NodeResult<SublistNode> {
	const startState = skipTrivia(parserState);
	const startIndex = startState.index;
	const first = parsePipeline({
		parserState: startState,
		context,
	});
	const rest = readSublistRest({
		parserState: first.parserState,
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
			kind: "sublist",
			range: enclosingRange(rangeFromTokens(tokens, first.node.range), [
				first.node,
				...rest.rest.map((item) => item.pipeline),
			]),
			first: first.node,
			rest: rest.rest,
		},
		parserState: rest.parserState,
	};
}

function readSublistRest({
	parserState,
	context,
	rest,
}: {
	readonly parserState: ParseState;
	readonly context: ParserContext;
	readonly rest: readonly SublistContinuation[];
}): SublistRestResult {
	const initial = {
		current: skipTrivia(parserState),
		collected: collectArray<SublistContinuation>(rest),
	};

	return loop<typeof initial, SublistRestResult>(
		initial,
		({ current, collected }) => {
			const token = currentToken(current);
			const type = logicalOperatorType(token);

			if (current.control.stopped || !type) {
				return done({ rest: collected, parserState: current });
			}

			const parsed = parsePipeline({
				parserState: skipContinuedTrivia(advanceState(current)),
				context,
			});

			return again({
				current: skipTrivia(parsed.parserState),
				collected: appendItems(collected, {
					operator: createLogicalOperator(token, type),
					pipeline: parsed.node,
				}),
			});
		},
	);
}
