import { SpecialCharacters } from "../character";
import { advance, type Cursor } from "../cursor";
import { current } from "../cursor/current";
import { position } from "../cursor/position";
import { delimitedEnd } from "../delimiter";
import { hereDocHeader } from "../delimiter/hereDocHeader";
import { createToken } from "../token";
import type { LexicalContext } from "./context";
import { readHereDocuments } from "./heredoc";
import { isContinuation } from "./isContinuation";
import { isNewline } from "./isNewline";
import { isHorizontalWhitespace } from "./predicate";
import type { ReadResult } from "./reader/result";
import { readShellToken } from "./readShellToken";
import { singleToken } from "./singleToken";
import type { TokenizeStepInput, TokenReadResult } from "./step";
import { wordToken } from "./wordToken";

function lineToken({
	kind,
	cursor,
	result,
	sourceFile,
}: {
	readonly kind: "continuation" | "newline";
	readonly cursor: Cursor;
	readonly result: ReadResult<string>;
	readonly sourceFile: string;
}): TokenReadResult {
	const token = createToken({
		kind,
		value: result.value,
		sourceFile,
		range: { start: position(cursor), end: position(result.cursor) },
	});

	return { cursor: result.cursor, value: { tokens: [token], diagnostics: [] } };
}

function startsPatternParenthesis(
	cursor: Cursor,
	context: Pick<LexicalContext, "previous">,
): boolean {
	const previous = context.previous;

	return (
		current(cursor) === "(" &&
		previous?.kind === "word" &&
		previous.range.end.offset === position(cursor).offset &&
		!previous.value.endsWith("=") &&
		(previous.value.includes("*") ||
			previous.value.includes("?") ||
			cursor.text[position(cursor).offset + 1] === "#")
	);
}

export function readNext({
	scanState,
	sourceFile,
	reader,
	isWordBoundary,
}: TokenizeStepInput): TokenReadResult {
	if (scanState.context.heredocs.readHereDocs) {
		const result = readHereDocuments({
			cursor: scanState.cursor,
			requests: scanState.context.heredocs.pendingHereDocs,
			sourceFile,
		});

		return {
			cursor: result.cursor,
			value: { tokens: result.tokens, diagnostics: result.diagnostics },
		};
	}

	const cursor = scanState.cursor;
	const start = position(cursor);
	const pendingHeader = scanState.context.heredocs.awaitingHereDoc;
	const header = pendingHeader
		? hereDocHeader({
				text: cursor.text,
				start: pendingHeader.operatorOffset,
				scan: delimitedEnd,
			})
		: null;

	if (
		header &&
		header.end > start.offset &&
		!isHorizontalWhitespace(current(cursor)) &&
		!isNewline(cursor) &&
		!isContinuation(cursor)
	) {
		return wordToken(
			reader.word(
				cursor,
				(candidate) => position(candidate).offset >= header.end,
			),
		);
	}

	return readShellInput({ reader, sourceFile, scanState, isWordBoundary });
}

function readShellInput({
	reader,
	sourceFile,
	scanState,
	isWordBoundary,
}: TokenizeStepInput): TokenReadResult {
	const cursor = scanState.cursor;
	const start = position(cursor);

	if (isContinuation(cursor)) {
		return lineToken({
			kind: "continuation",
			cursor,
			result: reader.line.continuation(cursor),
			sourceFile,
		});
	}

	if (isNewline(cursor)) {
		return lineToken({
			kind: "newline",
			cursor,
			result: reader.line.newline(cursor),
			sourceFile,
		});
	}

	if (isHorizontalWhitespace(current(cursor))) {
		return singleToken(reader.whitespace(cursor));
	}

	if (
		current(cursor) === SpecialCharacters.hash &&
		(scanState.context.kind === "command" || scanState.context.kind === "array")
	) {
		return singleToken(reader.comment(cursor));
	}

	if (startsPatternParenthesis(cursor, scanState.context)) {
		const end = delimitedEnd({
			text: cursor.text,
			start: start.offset,
			kind: "patternParen",
		});

		if (end !== null) {
			const result = advance(cursor, end - start.offset);

			return singleToken({
				cursor: result.cursor,
				value: createToken({
					kind: "word",
					value: result.value,
					sourceFile,
					range: { start, end: position(result.cursor) },
				}),
			});
		}
	}

	return readShellToken({
		cursor,
		reader,
		isWordBoundary,
		context: scanState.context,
	});
}
