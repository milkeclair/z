import { appendItems } from "../../../../util/appendItems";
import { collectArray } from "../../../../util/collectArray";
import type { ListNode, WordNode, WordPartNode } from "../../../ast";
import { Lexer, type SourceRange } from "../../../lexer";
import { type CommentContext, mergeComments } from "../../comment";
import type { ParserDiagnostic } from "../../diagnostic";

import { rangeWithinText } from "../../rangeWithinText";
import type { NodeResult, ParseState } from "../../state";
import { advanceState } from "../../state/advanceState";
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
	readonly parserState: Pick<ParseState, "input" | "control">;
	readonly comments: CommentContext;
}): BodyResult {
	const prefix = raw[0] === "`" ? 1 : 2;
	const closed = raw.endsWith(prefix === 1 ? "`" : ")");
	const content = raw.slice(prefix, closed ? -1 : undefined);
	const { tokens, lexed } = substitutionTokens({
		content,
		parserState,
		range,
		raw,
		prefix,
	});

	const parsed = parserState.input.parseSubstitution(tokens, {
		sourceFile: parserState.input.sourceFile,
		comments,
		nesting: {
			depth: parserState.control.nesting.depth + 1,
			limit: parserState.control.nesting.limit,
		},
	});
	const lexical = substitutionDiagnostics({
		lexed,
		parserState,
		range,
		raw,
		prefix,
	});
	const closing: readonly ParserDiagnostic[] = closed
		? []
		: [
				{
					kind: "missingClosingParen",
					message: "Missing substitution closing parenthesis",
					sourceFile: parserState.input.sourceFile,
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
		tokens: parserState.input.tokens,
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
				return {
					comments: previous.comments,
					diagnostics: previous.diagnostics,
					parts: appendItems(previous.parts, part),
				};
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
			control: {
				...next.control,
				stopped:
					next.control.stopped ||
					parsed.diagnostics.some(
						(item) => item.kind === "nestingLimitExceeded",
					),
			},
			diagnostics: [...next.diagnostics, ...parsed.diagnostics],
		},
	};
}

type SubstitutionSource = {
	readonly content: string;
	readonly parserState: Pick<ParseState, "input" | "control">;
	readonly range: SourceRange;
	readonly raw: string;
	readonly prefix: 2 | 1;
};

function substitutionTokens({
	content,
	parserState,
	range,
	raw,
	prefix,
}: SubstitutionSource) {
	const lexed = Lexer.tokenize(content, {
		sourceFile: parserState.input.sourceFile,
	});
	const tokens = lexed.tokens.map((token) => ({
		...token,
		range: rangeWithinText({
			range,
			text: raw,
			startOffset: token.range.start.offset + prefix,
			endOffset: token.range.end.offset + prefix,
		}),
		metadata: {
			...token.metadata,
			hereDoc: token.metadata.hereDoc
				? {
						...token.metadata.hereDoc,
						operatorOffset:
							token.metadata.hereDoc.operatorOffset +
							range.start.offset +
							prefix,
					}
				: undefined,
		},
	}));

	return { tokens, lexed };
}

type SubstitutionDiagnostics = {
	readonly lexed: import("../../../lexer").TokenizeResult;
	readonly parserState: Pick<ParseState, "input" | "control">;
	readonly range: SourceRange;
	readonly raw: string;
	readonly prefix: 2 | 1;
};

function substitutionDiagnostics({
	lexed,
	parserState,
	range,
	raw,
	prefix,
}: SubstitutionDiagnostics) {
	const lexical = lexed.diagnostics.map(
		(diagnostic): ParserDiagnostic => ({
			kind: "unexpectedToken",
			message: diagnostic.message,
			sourceFile: parserState.input.sourceFile,
			range: rangeWithinText({
				range,
				text: raw,
				startOffset: diagnostic.range.start.offset + prefix,
				endOffset: diagnostic.range.end.offset + prefix,
			}),
		}),
	);

	return lexical;
}
