import type { Cursor } from "../../../cursor";
import { position } from "../../../cursor";
import type { LexerDiagnostic } from "../../../diagnostic";
import { scan } from "../../../scan";
import type { Token } from "../../../token";
import { createToken } from "../../../token";
import type { ReadResult } from "../result";
import { readWordDone, readWordStep } from "./part";
import type { WordState } from "./state";
import { initialWordState } from "./state";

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
