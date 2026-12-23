import { again, done, loop } from "../../../util/loop";
import { pushStack, type Stack, stackValues } from "../../../util/stack";
import type { ListItemNode, ListNode } from "../../ast";
import type { ParserContext } from "../context";
import { parseListItem } from "../listItem";
import { rangeFromTokens } from "../range";
import type { NodeResult, ParseState } from "../state";
import { advanceState, currentToken, skipTrivia, tokenSlice } from "../state";
import { listTerminatorType } from "./terminator";
import type { ListEnd } from "./types";

type ListItemsResult = {
	readonly items: readonly ListItemNode[];
	readonly parserState: ParseState;
};

export function parseList(
	parserState: ParseState,
	isEnd: ListEnd,
): NodeResult<ListNode> {
	const context: ParserContext = {
		parseNestedList: (nestedState, nestedEnd) =>
			parseNestedList({ parserState: nestedState, isEnd: nestedEnd, context }),
	};

	return parseNestedList({ parserState, isEnd, context });
}

function parseNestedList({
	parserState,
	isEnd,
	context,
}: {
	readonly parserState: ParseState;
	readonly isEnd: ListEnd;
	readonly context: ParserContext;
}): NodeResult<ListNode> {
	const startIndex = parserState.index;
	const result = parseListItems({
		parserState,
		context,
		isEnd,
	});
	const tokens = tokenSlice({
		parserState: result.parserState,
		startIndex,
		endIndexExclusive: result.parserState.index,
	});

	return {
		node: {
			kind: "list",
			range: rangeFromTokens(tokens, {
				start: currentToken(result.parserState).range.start,
				end: currentToken(result.parserState).range.start,
			}),
			items: result.items,
		},
		parserState: result.parserState,
	};
}

function parseListItems({
	parserState,
	context,
	isEnd,
}: {
	readonly parserState: ParseState;
	readonly context: ParserContext;
	readonly isEnd: ListEnd;
}): ListItemsResult {
	type Progress = {
		readonly parserState: ParseState;
		readonly items: Stack<ListItemNode> | null;
	};

	const result = loop<Progress, Progress>(
		{ parserState: skipTrivia(parserState), items: null },
		(progress) => {
			const { parserState: current, items } = progress;
			const token = currentToken(current);

			if (isEnd(token)) {
				return done(progress);
			}

			if (current.control.stopped) {
				const range = {
					start: token.range.start,
					end: current.input.eof.range.end,
				};
				const item: ListItemNode = {
					kind: "listItem",
					range,
					terminator: null,
					sublist: { kind: "unknown", range, reason: "nestingLimitExceeded" },
				};

				return done({
					items: pushStack(item, items),
					parserState: { ...current, index: current.input.tokens.length - 1 },
				});
			}

			if (listTerminatorType(token)) {
				return again({ parserState: skipTrivia(advanceState(current)), items });
			}

			const item = parseListItem({ parserState: current, context });
			const next =
				item.parserState.index === current.index &&
				!isEnd(currentToken(item.parserState))
					? advanceState(item.parserState)
					: item.parserState;

			return again({
				parserState: skipTrivia(next),
				items: pushStack(item.node, items),
			});
		},
	);

	return {
		items: Array.from(stackValues(result.items)).toReversed(),
		parserState: result.parserState,
	};
}
