import type { UnknownNode } from "../../ast";
import type { Token } from "../../lexer";
import type { NodeResult, ParseState } from "../state";
import { addDiagnostic, advanceState } from "../state";

export function createUnknownCommand(
	parserState: ParseState,
	token: Token,
	message: string,
	options: {
		readonly consume?: boolean;
	} = {},
): NodeResult<UnknownNode> {
	const diagnosed = addDiagnostic({
		parserState,
		kind: "unknownCommand",
		message,
		tokens: [token],
	});
	const consume = options.consume ?? true;
	const nextState =
		token.kind === "eof" || !consume ? diagnosed : advanceState(diagnosed);

	return {
		node: {
			kind: "unknown",
			range: token.range,
			reason: "unknownCommand",
		},
		parserState: nextState,
	};
}
