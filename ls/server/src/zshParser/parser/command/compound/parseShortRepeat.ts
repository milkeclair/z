import type { CommandNode, CompoundCommandNode, ListNode } from "../../../ast";
import type { ParserContext } from "../../context";
import { enclosingRange } from "../../enclosingRange";
import { rangeFromTokens } from "../../rangeFromTokens";
import { readTrailingRedirects } from "../../redirect/readTrailingRedirects";
import type { NodeResult, ParseState } from "../../state";
import { advanceState } from "../../state/advanceState";
import { currentToken } from "../../state/cursor";
import { tokenSlice } from "../../state/tokenSlice";
import { skipTrivia } from "../../state/trivia";
import { textForRange } from "../../textForRange";
import { readWordNode } from "../../word/composite";

function listFromCommand(command: CommandNode): ListNode {
	const range = command.range;

	return {
		kind: "list",
		range,
		items: [
			{
				kind: "listItem",
				range,
				terminator: null,
				sublist: {
					kind: "sublist",
					range,
					rest: [],
					first: {
						kind: "pipeline",
						range,
						prefix: { timing: null, modifier: null },
						first: command,
						rest: [],
					},
				},
			},
		],
	};
}

export function parseShortRepeat({
	parserState,
	context,
	redirects,
}: {
	readonly parserState: ParseState;
	readonly context: ParserContext;
	readonly redirects: boolean;
}): NodeResult<CompoundCommandNode> {
	const keyword = currentToken(parserState);
	const count = readWordNode(skipTrivia(advanceState(parserState)));
	const result = context.parseCommand({
		parserState: skipTrivia(count.parserState),
		context,
		readBodyRedirects: false,
	});
	const post = redirects
		? readTrailingRedirects(result.parserState)
		: { parserState: result.parserState, redirects: [] };
	const tokens = tokenSlice({
		parserState: post.parserState,
		startIndex: parserState.index,
		endIndexExclusive: post.parserState.index,
	});

	const headerRange = rangeFromTokens(tokens, keyword.range);
	const range = enclosingRange(headerRange, [result.node, ...post.redirects]);

	return {
		node: {
			kind: "repeatCommand",
			range,
			syntax: {
				raw:
					range.end.offset === headerRange.end.offset
						? tokens.map((token) => token.value).join("")
						: textForRange(parserState.input.tokens, range),
				keyword: keyword.range,
				close: null,
				postBodyRedirects: post.redirects,
			},
			count: count.node,
			body: listFromCommand(result.node),
		},
		parserState: post.parserState,
	};
}
