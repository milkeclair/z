import type { Cursor } from "../../../cursor";
import { position } from "../../../cursor/position";
import type { LexerDiagnostic } from "../../../diagnostic";
import { scan } from "../../../scan";
import { createToken, type Token } from "../../../token";
import type { ReadResult } from "../result";
import { readWordDone } from "./part";
import { readWordStep } from "./readWordStep";
import { initialWordState, type WordState } from "./state";

export type WordBoundary = (cursor: Cursor) => boolean;

type ReadWordContext = {
	readonly sourceFile: string;
	readonly cursor: Cursor;
	readonly isWordBoundary: WordBoundary;
};

type WordReadValue = {
	readonly token: Token;
	readonly diagnostics: readonly LexerDiagnostic[];
};

export function readWord({
	sourceFile,
	cursor,
	isWordBoundary,
}: ReadWordContext): ReadResult<WordReadValue> {
	const start = position(cursor);
	const result = scan({
		scanState: initialWordState(cursor),
		done: (scanState: WordState) => readWordDone({ isWordBoundary, scanState }),
		step: (scanState: WordState) => readWordStep({ sourceFile, scanState }),
	});

	return {
		value: {
			token: createToken({
				kind: "word",
				value: result.accumulatedText,
				sourceFile,
				range: { start, end: position(result.cursor) },
				metadata: { quoted: result.quoted, quoteKind: result.tokenQuoteKind },
			}),
			diagnostics: result.diagnostics,
		},
		cursor: result.cursor,
	};
}
