import { SpecialCharacters } from "../../../character";
import type { Cursor } from "../../../cursor";
import { advance, current, eof, position } from "../../../cursor";
import type { SourcePosition } from "../../../token";
import { quoteKind } from "../../../token";
import { readQuote } from "../quote";
import { createUnclosedQuoteDiagnostic } from "./diagnostic";
import { readBackslash } from "./escape";
import type { WordState } from "./state";

function readQuotedPart({
	sourceFile,
	scanState,
	quoteStart,
	quotedPart,
}: {
	readonly sourceFile: string;
	readonly scanState: WordState;
	readonly quoteStart: SourcePosition;
	readonly quotedPart: NonNullable<ReturnType<typeof readQuote>>;
}): WordState {
	const nextState: WordState = {
		cursor: quotedPart.cursor,
		accumulatedText: scanState.accumulatedText + quotedPart.value.text,
		quoted: true,
		tokenQuoteKind: quoteKind(
			scanState.tokenQuoteKind,
			quotedPart.value.quoteKind,
		),
		diagnostics: scanState.diagnostics,
	};

	if (!quotedPart.value.closed) {
		return {
			...nextState,
			diagnostics: [
				...scanState.diagnostics,
				createUnclosedQuoteDiagnostic({
					sourceFile,
					start: quoteStart,
					end: position(quotedPart.cursor),
					quote: quotedPart.value.quoteKind,
				}),
			],
		};
	} else {
		return nextState;
	}
}

export function readWordDone({
	isWordBoundary,
	scanState,
}: {
	readonly isWordBoundary: (cursor: Cursor) => boolean;
	readonly scanState: WordState;
}): boolean {
	return eof(scanState.cursor) || isWordBoundary(scanState.cursor);
}

export function readWordStep({
	sourceFile,
	scanState,
}: {
	readonly sourceFile: string;
	readonly scanState: WordState;
}): WordState {
	const quoteStart = position(scanState.cursor);
	const quotedPart = readQuote(scanState.cursor);

	if (quotedPart !== null) {
		return readQuotedPart({
			sourceFile,
			scanState,
			quoteStart,
			quotedPart,
		});
	} else if (current(scanState.cursor) === SpecialCharacters.backslash) {
		const result = readBackslash(scanState.cursor);

		return {
			cursor: result.cursor,
			accumulatedText: scanState.accumulatedText + result.value,
			quoted: true,
			tokenQuoteKind: quoteKind(scanState.tokenQuoteKind, "backslash"),
			diagnostics: scanState.diagnostics,
		};
	} else {
		const result = advance(scanState.cursor);

		return {
			cursor: result.cursor,
			accumulatedText: scanState.accumulatedText + result.value,
			quoted: scanState.quoted,
			tokenQuoteKind: scanState.tokenQuoteKind,
			diagnostics: scanState.diagnostics,
		};
	}
}
