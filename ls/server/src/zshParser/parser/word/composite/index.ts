import { appendItems, collectArray } from "../../../../util/collections";
import type { ListNode, WordNode, WordPartNode } from "../../../ast";
import type { SourceRange } from "../../../lexer";
import { Lexer } from "../../../lexer";
import { type CommentContext, mergeComments } from "../../comment";
import type { ParserDiagnostic } from "../../diagnostic";
import { parseWithContext } from "../../parse";
import { rangeWithinText } from "../../range";
import type { NodeResult, ParseState } from "../../state";
import { advanceState } from "../../state";
import { createWordNode } from "..";
import { createCompositeWord } from "./node";
import { readWordTokens } from "./token";

type BodyResult = {
	readonly body: ListNode;
	readonly comments: CommentContext;
	readonly diagnostics: readonly ParserDiagnostic[];
};

function readSubstitutionBody({
	raw,
	range,
	parserState,
	comments,
}: {
	readonly raw: string;
	readonly range: SourceRange;
	readonly parserState: ParseState;
	readonly comments: CommentContext;
}): BodyResult {
	const prefix = raw.charCodeAt(0) === 96 ? 1 : 2;
	const closed = raw.endsWith(prefix === 1 ? String.fromCharCode(96) : ")");
	const content = raw.slice(prefix, closed ? -1 : undefined);
	const lexed = Lexer.tokenize(content, { sourceFile: parserState.sourceFile });
	const tokens = lexed.tokens.map((token) => ({
		...token,
		range: rangeWithinText({
			range,
			text: raw,
			startOffset: token.range.start.offset + prefix,
			endOffset: token.range.end.offset + prefix,
		}),
		hereDoc: token.hereDoc
			? {
					...token.hereDoc,
					operatorOffset:
						token.hereDoc.operatorOffset + range.start.offset + prefix,
				}
			: undefined,
	}));

	const parsed = parseWithContext(tokens, {
		sourceFile: parserState.sourceFile,
		comments,
		nesting: {
			depth: parserState.nesting.depth + 1,
			limit: parserState.nesting.limit,
		},
	});
	const lexical = lexed.diagnostics.map(
		(diagnostic): ParserDiagnostic => ({
			kind: "unexpectedToken",
			message: diagnostic.message,
			sourceFile: parserState.sourceFile,
			range: rangeWithinText({
				range,
				text: raw,
				startOffset: diagnostic.range.start.offset + prefix,
				endOffset: diagnostic.range.end.offset + prefix,
			}),
		}),
	);
	const closing: readonly ParserDiagnostic[] = closed
		? []
		: [
				{
					kind: "missingClosingParen",
					message: "Missing substitution closing parenthesis",
					sourceFile: parserState.sourceFile,
					range,
				},
			];

	return {
		body: parsed.ast.body,
		comments: mergeComments(comments, parsed.ast.comments),
		diagnostics: [...parsed.diagnostics, ...lexical, ...closing],
	};
}

export function readWordNode(parserState: ParseState): NodeResult<WordNode> {
	const result = readWordTokens({
		tokens: parserState.tokens,
		index: parserState.index,
		collected: [],
	});
	const syntax =
		result.tokens.length === 1
			? createWordNode(result.tokens[0])
			: createCompositeWord(result.tokens);
	const parsed = syntax.parts.reduce(
		(previous, part) => {
			if (
				part.kind !== "commandSubstitution" &&
				part.kind !== "processSubstitution"
			) {
				return { ...previous, parts: appendItems(previous.parts, part) };
			}

			const body = readSubstitutionBody({
				raw: part.raw,
				range: part.range,
				parserState,
				comments: previous.comments,
			});

			return {
				parts: appendItems(previous.parts, { ...part, body: body.body }),
				comments: body.comments,
				diagnostics: previous.diagnostics.concat(body.diagnostics),
			};
		},
		{
			parts: collectArray<WordPartNode>(),
			comments: parserState.comments,
			diagnostics: collectArray<ParserDiagnostic>(),
		},
	);
	const next = advanceState(parserState, result.nextIndex - parserState.index);

	return {
		node: { ...syntax, parts: parsed.parts },
		parserState: {
			...next,
			comments: parsed.comments,
			stopped:
				next.stopped ||
				parsed.diagnostics.some((item) => item.kind === "nestingLimitExceeded"),
			diagnostics: [...next.diagnostics, ...parsed.diagnostics],
		},
	};
}
