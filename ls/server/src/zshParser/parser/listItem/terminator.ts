import type { ListTerminatorNode, ListTerminatorType } from "../../ast";
import { listTerminatorType } from "../list/terminator";
import type { NodeResult, ParseState } from "../state";
import { advanceState, currentToken } from "../state";

export function readListTerminator(
	parserState: ParseState,
): NodeResult<ListTerminatorNode | null> {
	const token = currentToken(parserState);
	const type = listTerminatorType(token);

	if (!type) {
		return {
			node: null,
			parserState,
		};
	} else {
		return createListTerminatorNode(parserState, type);
	}
}

function createListTerminatorNode(
	parserState: ParseState,
	type: ListTerminatorType,
): NodeResult<ListTerminatorNode> {
	const token = currentToken(parserState);

	return {
		node: {
			kind: "terminator",
			range: token.range,
			type,
		},
		parserState: advanceState(parserState),
	};
}
