import { appendItems, collectArray } from "../../../util/collections";
import { again, done, loop } from "../../../util/loop";
import type { HereDocumentNode, RedirectNode, WordNode } from "../../ast";
import type { SourceRange, Token } from "../../lexer";
import { areAdjacentTokens } from "../range";
import type { NodeResult, ParseState } from "../state";
import {
	addDiagnostic,
	advanceState,
	currentToken,
	skipInlineTrivia,
} from "../state";
import { readWordNode } from "../word/composite";
import { isProcessSubstitutionStart } from "../word/composite/token";

type RedirectsReadResult = {
	readonly redirects: readonly RedirectNode[];
	readonly parserState: ParseState;
};

type RedirectReadResult = NodeResult<RedirectNode> & {
	readonly syntaxEndIndex: number;
};

export function isRedirectStart(parserState: ParseState): boolean {
	const token = currentToken(parserState);

	return (
		!isProcessSubstitutionStart(parserState.tokens, parserState.index) &&
		(token.operatorKind === "redirect" || isFdRedirectStart(parserState))
	);
}

export function readPostCommandRedirects(
	parserState: ParseState,
): RedirectsReadResult {
	const initial = {
		current: parserState,
		redirects: collectArray<RedirectNode>(),
	};

	return loop<typeof initial, RedirectsReadResult>(initial, (progress) => {
		const candidate = skipInlineTrivia(progress.current);

		if (!isRedirectStart(candidate)) {
			return done({
				redirects: progress.redirects,
				parserState: progress.current,
			});
		}

		const result = readRedirectNode(candidate);

		return again({
			current: result.parserState,
			redirects: appendItems(progress.redirects, result.node),
		});
	});
}

export function readRedirectNode(parserState: ParseState): RedirectReadResult {
	const fd = readRedirectFd(parserState);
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
		isProcessSubstitutionStart(afterOperator.tokens, afterOperator.index)
	) {
		const target =
			operator.value === "<<" || operator.value === "<<-"
				? readHereDocumentDelimiter(afterOperator)
				: readWordNode(afterOperator);
		const nextState = target.parserState;
		const bodyToken =
			operator.value === "<<" || operator.value === "<<-"
				? parserState.tokens.find(
						(token) =>
							token.kind === "hereDocBody" &&
							token.hereDoc?.operatorOffset === operator.range.start.offset,
					)
				: undefined;
		const closingToken = bodyToken?.hereDoc?.closed
			? parserState.tokens.find(
					(token) =>
						token.kind === "hereDocEnd" &&
						token.hereDoc?.operatorOffset === operator.range.start.offset,
				)
			: undefined;
		const hereDocument: HereDocumentNode | null = bodyToken?.hereDoc
			? {
					kind: "hereDocument",
					range: bodyToken.range,
					raw: bodyToken.value,
					delimiter: bodyToken.hereDoc.delimiter,
					quoted: bodyToken.hereDoc.quoted,
					stripTabs: bodyToken.hereDoc.stripTabs,
					close: closingToken?.range ?? null,
				}
			: null;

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
			syntaxEndIndex: parserState.index + operatorLength,
		};
	}
}

function readRedirectFd(parserState: ParseState): Token | null {
	return isFdRedirectStart(parserState) ? currentToken(parserState) : null;
}

function isFdRedirectStart(parserState: ParseState): boolean {
	const token = currentToken(parserState);
	const next = currentToken(advanceState(parserState));

	return (
		token.kind === "word" &&
		isDigits(token.value) &&
		next.operatorKind === "redirect" &&
		areAdjacentTokens(token, next)
	);
}

function redirectOperatorRange(fd: Token | null, operator: Token): SourceRange {
	if (!fd) {
		return operator.range;
	} else {
		return {
			start: fd.range.start,
			end: operator.range.end,
		};
	}
}

function isDigits(value: string): boolean {
	return value.length > 0 && [...value].every(isAsciiDigit);
}

function isAsciiDigit(char: string): boolean {
	return char >= "0" && char <= "9";
}

function readHereDocumentDelimiter(
	parserState: ParseState,
): NodeResult<WordNode> {
	const token = currentToken(parserState);

	return {
		node: {
			kind: "word",
			range: token.range,
			raw: token.value,
			quoted: token.quoted,
			quoteKind: token.quoteKind,
			parts: [
				{ kind: "stringLiteral", range: token.range, value: token.value },
			],
		},
		parserState: advanceState(parserState),
	};
}
