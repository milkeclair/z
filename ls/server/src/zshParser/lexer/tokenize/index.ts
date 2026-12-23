import { SpecialCharacters } from "../character";
import type { Cursor } from "../cursor";
import { createCursor } from "../cursor/createCursor";
import { eof } from "../cursor/eof";
import { position } from "../cursor/position";
import type { LexerDiagnostic } from "../diagnostic";
import { createToken, type Token, type TokenizeOptions } from "../token";
import { isWordBoundary } from "./boundary";
import { createLexicalContext, type LexicalContext } from "./context";
import { Reader } from "./reader";
import { readTokenizeStep } from "./step";

export type TokenizeState = {
	readonly context: LexicalContext;
	readonly cursor: Cursor;
	readonly tokens: readonly Token[];
	readonly diagnostics: readonly LexerDiagnostic[];
};

export type TokenizeResult = {
	readonly tokens: readonly Token[];
	readonly diagnostics: readonly LexerDiagnostic[];
};

export function tokenize(
	input: string,
	options: TokenizeOptions = {},
): TokenizeResult {
	const sourceFile = options.sourceFile ?? SpecialCharacters.empty;
	const cursor = createCursor(input);
	const reader = Reader({ sourceFile });
	const initial: TokenizeState = {
		cursor,
		tokens: [],
		diagnostics: [],
		context: createLexicalContext(),
	};

	const chunks = Array.from(
		readTokens({ scanState: initial, sourceFile, reader }),
	);

	return {
		tokens: chunks.flatMap((chunk) => chunk.tokens),
		diagnostics: chunks.flatMap((chunk) => chunk.diagnostics),
	};
}

function* readTokens({
	scanState,
	sourceFile,
	reader,
}: {
	readonly scanState: TokenizeState;
	readonly sourceFile: string;
	readonly reader: ReturnType<typeof Reader>;
}): Generator<TokenizeResult> {
	while (!eof(scanState.cursor) || scanState.context.heredocs.readHereDocs) {
		scanState = readTokenizeStep({
			scanState,
			sourceFile,
			reader,
			isWordBoundary,
		});
		yield { tokens: scanState.tokens, diagnostics: scanState.diagnostics };
	}

	const end = position(scanState.cursor);
	yield {
		tokens: [
			createToken({
				kind: "eof",
				value: SpecialCharacters.empty,
				sourceFile,
				range: { start: end, end },
			}),
		],
		diagnostics: Array.from(
			unclosedHereDocuments({ context: scanState.context, sourceFile, end }),
		),
	};
}

function* unclosedHereDocuments({
	context,
	sourceFile,
	end,
}: {
	readonly context: LexicalContext | null;
	readonly sourceFile: string;
	readonly end: ReturnType<typeof position>;
}): Generator<LexerDiagnostic> {
	while (context) {
		for (const request of context.heredocs.pendingHereDocs) {
			yield {
				kind: "unclosedHereDocument",
				message: "Missing here-document delimiter " + request.delimiter,
				sourceFile,
				range: { start: end, end },
			};
		}

		context = context.parent;
	}
}
