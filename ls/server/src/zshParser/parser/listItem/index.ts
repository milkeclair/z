import type { ListItemNode } from "../../ast";
import type { ParserContext } from "../context";
import { enclosingRange } from "../enclosingRange";
import { rangeFromTokens } from "../rangeFromTokens";
import type { NodeResult, ParseState } from "../state";
import { tokenSlice } from "../state/tokenSlice";
import { skipTrivia } from "../state/trivia";
import { parseSublist } from "../sublist";
import { readListTerminator } from "./terminator";

export function parseListItem({
	parserState,
	context,
}: {
	readonly parserState: ParseState;
	readonly context: ParserContext;
}): NodeResult<ListItemNode> {
	const startIndex = parserState.index;
	const sublist = parseSublist({
		parserState,
		context,
	});
	const terminator = readListTerminator(skipTrivia(sublist.parserState));
	const tokens = tokenSlice({
		parserState: terminator.parserState,
		startIndex,
		endIndexExclusive: terminator.parserState.index,
	});

	return {
		node: {
			kind: "listItem",
			range: enclosingRange(rangeFromTokens(tokens, sublist.node.range), [
				sublist.node,
			]),
			sublist: sublist.node,
			terminator: terminator.node,
		},
		parserState: terminator.parserState,
	};
}
