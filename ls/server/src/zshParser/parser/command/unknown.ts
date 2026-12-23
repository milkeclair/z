import type { UnknownNode } from "../../ast";
import type { Token } from "../../lexer";
import type { NodeResult, ParseState } from "../state";
import { advanceState } from "../state/advanceState";
import { addDiagnostic } from "../state/diagnostic";

export function createUnknownCommand({
	parserState,
	token,
	message,
	options = {},
}: {
	readonly parserState: ParseState;
	readonly token: Token;
	readonly message: string;
	readonly options?: {
		readonly consume?: boolean;
	};
}): NodeResult<UnknownNode> {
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
