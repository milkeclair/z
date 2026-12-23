import type { HereDocumentNode, RedirectNode, WordNode } from "../../ast";
import type { SourceRange, Token } from "../../lexer";
import type { NodeResult, ParseState } from "../state";
import { advanceState } from "../state/advanceState";
import { currentToken } from "../state/cursor";
import { addDiagnostic } from "../state/diagnostic";
import { skipInlineTrivia } from "../state/skipInlineTrivia";
import { readWordNode } from "../word/composite";
import { startsProcessSubstitution } from "../word/composite/startsProcessSubstitution";
import { startsFdRedirect } from "./startsFdRedirect";

export type RedirectsReadResult = {
	readonly redirects: readonly RedirectNode[];
	readonly parserState: ParseState;
};

type RedirectReadResult = NodeResult<RedirectNode> & {
	readonly syntaxEndIndex: number;
};

export function readRedirectNode(parserState: ParseState): RedirectReadResult {
	const fd = startsFdRedirect(parserState) ? currentToken(parserState) : null;
	const operator = fd
		? currentToken(advanceState(parserState))
		: currentToken(parserState);
	const operatorLength = fd ? 2 : 1;
	const afterOperator = skipInlineTrivia(
		advanceState(parserState, operatorLength),
	);
	const targetToken = currentToken(afterOperator);

	const operatorValue = fd ? `${fd.value}${operator.value}` : operator.value;

	if (
		targetToken.kind === "word" ||
		startsProcessSubstitution(afterOperator.input.tokens, afterOperator.index)
	) {
		const target =
			operator.value === "<<" || operator.value === "<<-"
				? readHeredocDelimiter(afterOperator)
				: readWordNode(afterOperator);
		const nextState = target.parserState;
		const { closingToken, bodyToken, hereDocument } = attachedHeredoc(
			operator,
			parserState,
		);

		return {
			node: {
				kind: "redirect",
				range: {
					start: (fd ?? operator).range.start,
					end:
						closingToken?.range.end ??
						bodyToken?.range.end ??
						target.node.range.end,
				},
				operator: operatorValue,
				target: target.node,
				hereDocument,
			},
			parserState: nextState,
			syntaxEndIndex: nextState.index,
		};
	} else {
		return missingTarget({
			afterOperator,
			operator,
			fd,
			operatorValue,
			syntaxEndIndex: parserState.index + operatorLength,
		});
	}
}

function redirectOperatorRange(
	fd: Token | null,
	operator: Pick<Token, "range">,
): SourceRange {
	if (!fd) {
		return operator.range;
	} else {
		return {
			start: fd.range.start,
			end: operator.range.end,
		};
	}
}

function readHeredocDelimiter(parserState: ParseState): NodeResult<WordNode> {
	const token = currentToken(parserState);

	return {
		node: {
			kind: "word",
			range: token.range,
			raw: token.value,
			quoting: {
				quoted: token.metadata.quoted,
				quoteKind: token.metadata.quoteKind,
			},
			parts: [
				{ kind: "stringLiteral", range: token.range, value: token.value },
			],
		},
		parserState: advanceState(parserState),
	};
}

function attachedHeredoc(
	operator: Pick<Token, "value" | "range">,
	parserState: Pick<ParseState, "input">,
) {
	const bodyToken =
		operator.value === "<<" || operator.value === "<<-"
			? parserState.input.tokens.find(
					(token) =>
						token.kind === "hereDocBody" &&
						token.metadata.hereDoc?.operatorOffset ===
							operator.range.start.offset,
				)
			: undefined;
	const closingToken = bodyToken?.metadata.hereDoc?.closed
		? parserState.input.tokens.find(
				(token) =>
					token.kind === "hereDocEnd" &&
					token.metadata.hereDoc?.operatorOffset ===
						operator.range.start.offset,
			)
		: undefined;
	const hereDocument: HereDocumentNode | null = bodyToken?.metadata.hereDoc
		? {
				kind: "hereDocument",
				range: bodyToken.range,
				raw: bodyToken.value,
				marker: {
					delimiter: bodyToken.metadata.hereDoc.delimiter,
					quoted: bodyToken.metadata.hereDoc.quoted,
					stripTabs: bodyToken.metadata.hereDoc.stripTabs,
				},
				close: closingToken?.range ?? null,
			}
		: null;

	return { closingToken, bodyToken, hereDocument };
}

type MissingTarget = {
	readonly afterOperator: ParseState;
	readonly operator: Token;
	readonly fd: Token | null;
	readonly operatorValue: string;
	readonly syntaxEndIndex: number;
};

function missingTarget({
	afterOperator,
	operator,
	fd,
	operatorValue,
	syntaxEndIndex,
}: MissingTarget): RedirectReadResult {
	const diagnosed = addDiagnostic({
		parserState: afterOperator,
		kind: "unexpectedToken",
		message: `Missing redirect target after ${operator.value}`,
		tokens: [operator],
	});

	return {
		node: {
			kind: "redirect",
			range: redirectOperatorRange(fd, operator),
			operator: operatorValue,
			target: null,
			hereDocument: null,
		},
		parserState: diagnosed,
		syntaxEndIndex,
	};
}
