import { type OperatorDefinition, SpecialCharacters } from "../character";
import { advance, type Cursor } from "../cursor";
import { current } from "../cursor/current";
import { position } from "../cursor/position";
import { delimitedEnd } from "../delimiter";
import { hereDocHeader } from "../delimiter/hereDocHeader";
import type { LexerDiagnostic } from "../diagnostic";
import { createToken, type Token } from "../token";
import { advanceLexicalContext } from "./advanceLexicalContext";
import type { LexicalContext } from "./context";
import { findOperator } from "./findOperator";
import { readHereDocuments } from "./heredoc";
import type { TokenizeState } from "./index";
import { isContinuation } from "./isContinuation";
import { isDollarOpen } from "./isDollarOpen";
import { isNewline } from "./isNewline";
import { isProcessOpen } from "./isProcessOpen";
import { isHorizontalWhitespace } from "./predicate";
import type { Reader } from "./reader";
import type { ReadResult } from "./reader/result";

type TokenReader = ReturnType<typeof Reader>;

type TokenizeStepValue = {
	readonly tokens: readonly Token[];
	readonly diagnostics: readonly LexerDiagnostic[];
};

type TokenizeStepInput = {
	readonly scanState: TokenizeState;
	readonly sourceFile: string;
	readonly reader: TokenReader;
	readonly isWordBoundary: (cursor: Cursor) => boolean;
};

type TokenReadResult = ReadResult<TokenizeStepValue>;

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

function singleToken(result: ReadResult<Token>): TokenReadResult {
	return {
		cursor: result.cursor,
		value: { tokens: [result.value], diagnostics: [] },
	};
}

function wordToken(result: ReturnType<TokenReader["word"]>): TokenReadResult {
	return {
		cursor: result.cursor,
		value: {
			tokens: [result.value.token],
			diagnostics: result.value.diagnostics,
		},
	};
}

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

function readNext({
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

function operatorAt(
	cursor: Cursor,
	context: LexicalContext,
): OperatorDefinition | null {
	const found = findOperator(cursor);

	if (found?.kind === "arithmeticEnd" && context.kind !== "arithmetic") {
		return { value: ")", kind: "rightParen" };
	}

	const arithmetic = context.kind === "arithmetic" || context.kind === "math";

	if (
		found?.kind === "arithmeticStart" &&
		(isProcessOpen(context, position(cursor).offset) ||
			(arithmetic && !isDollarOpen(context, position(cursor).offset)))
	) {
		return { value: "(", kind: "leftParen" };
	}

	return found;
}

function readShellToken({
	cursor,
	context,
	reader,
	isWordBoundary,
}: {
	readonly cursor: Cursor;
	readonly context: LexicalContext;
	readonly reader: Pick<TokenReader, "operator" | "word">;
	readonly isWordBoundary: (cursor: Cursor) => boolean;
}): TokenReadResult {
	const operator = operatorAt(cursor, context);

	return operator
		? singleToken(reader.operator(cursor, operator))
		: wordToken(reader.word(cursor, isWordBoundary));
}
