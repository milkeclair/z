import type { ParserDiagnosticKind } from "../../ast";
import type { Token } from "../../lexer";
import { createParserDiagnostic } from "../diagnostic";
import { rangeFromTokens } from "../rangeFromTokens";
import { currentToken } from "./cursor";
import type { ParseState } from "./types";

export function addDiagnostic({
	parserState,
	kind,
	message,
	tokens,
}: {
	readonly parserState: ParseState;
	readonly kind: ParserDiagnosticKind;
	readonly message: string;
	readonly tokens: readonly Token[];
}): ParseState {
	if (parserState.control.stopped) {
		return parserState;
	}

	return {
		...parserState,
		diagnostics: [
			...parserState.diagnostics,
			createParserDiagnostic({
				kind,
				message,
				sourceFile: parserState.input.sourceFile,
				range: rangeFromTokens(tokens, currentToken(parserState).range),
			}),
		],
	};
}
