import type { Cursor } from "../cursor";
import { position } from "../cursor/position";
import type { LexerDiagnostic } from "../diagnostic";
import type { Token } from "../token";
import { advanceLexicalContext } from "./advanceLexicalContext";
import type { TokenizeState } from "./index";
import type { Reader } from "./reader";
import type { ReadResult } from "./reader/result";
import { readNext } from "./readNext";

export type TokenReader = ReturnType<typeof Reader>;

type TokenizeStepValue = {
	readonly tokens: readonly Token[];
	readonly diagnostics: readonly LexerDiagnostic[];
};

export type TokenizeStepInput = {
	readonly scanState: TokenizeState;
	readonly sourceFile: string;
	readonly reader: TokenReader;
	readonly isWordBoundary: (cursor: Cursor) => boolean;
};

export type TokenReadResult = ReadResult<TokenizeStepValue>;

export function readTokenizeStep(input: TokenizeStepInput): TokenizeState {
	const { scanState, sourceFile } = input;
	const result = readNext(input);
	const context = scanState.context.heredocs.readHereDocs
		? {
				...scanState.context,
				previous: result.value.tokens.at(-1) ?? scanState.context.previous,
				heredocs: {
					pendingHereDocs: [],
					awaitingHereDoc: null,
					readHereDocs: false,
				},
			}
		: result.value.tokens.reduce(advanceLexicalContext, scanState.context);
	const closesContext = result.value.tokens.some(
		(token) => token.metadata.operatorKind === scanState.context.close,
	);
	const unclosed: readonly LexerDiagnostic[] = closesContext
		? scanState.context.heredocs.pendingHereDocs.map((request) => ({
				kind: "unclosedHereDocument",
				message: "Missing here-document delimiter " + request.delimiter,
				sourceFile,
				range: {
					start: position(scanState.cursor),
					end: position(result.cursor),
				},
			}))
		: [];

	return {
		...scanState,
		context,
		cursor: result.cursor,
		tokens: result.value.tokens,
		diagnostics: [...result.value.diagnostics, ...unclosed],
	};
}
