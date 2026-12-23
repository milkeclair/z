import type { ListTerminatorNode, ListTerminatorType } from "../../ast";
import type { NodeResult, ParseState } from "../state";
import { advanceState } from "../state/advanceState";
import { currentToken } from "../state/cursor";
import { listTerminatorType } from "./listTerminatorType";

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
		return createListTerminator(parserState, type);
	}
}

function createListTerminator(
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
