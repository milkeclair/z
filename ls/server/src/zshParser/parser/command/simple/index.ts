import { collectArray } from "../../../../util/collections";
import { again, done, loop } from "../../../../util/loop";
import type { SimpleCommandNode } from "../../../ast";
import type { Token } from "../../../lexer";
import { isCommandBoundary } from "../../boundary";
import { enclosingRange, rangeFromTokens } from "../../range";
import { isRedirectStart, readRedirectNode } from "../../redirect";
import type { NodeResult, ParseState } from "../../state";
import {
	addDiagnostic,
	advanceState,
	currentToken,
	skipInlineTrivia,
	skipTrivia,
	tokenSlice,
} from "../../state";
import {
	startsParenthesizedWord,
	startsProcessSubstitution,
} from "../../word/composite/token";
import { createCommandSemantic } from "./semantic";
import type { SimpleCommandAccumulator } from "./types";
import { readCommandWord } from "./word";

export function parseSimpleCommand(
	parserState: ParseState,
): NodeResult<SimpleCommandNode> {
	const startState = skipTrivia(parserState);
	const accumulator = collectCommandParts({
		parserState: startState,
		span: { startIndex: startState.index, syntaxEndIndex: startState.index },
		prefix: { precommandModifiers: [], prefixAssignments: [] },
		invocation: { commandName: null, arguments: [], redirects: [] },
	});
	const tokens = tokenSlice({
		parserState: accumulator.parserState,
		startIndex: accumulator.span.startIndex,
		endIndexExclusive: accumulator.span.syntaxEndIndex,
	});

	return {
		node: {
			kind: "simpleCommand",
			range: enclosingRange(
				rangeFromTokens(tokens, currentToken(accumulator.parserState).range),
				accumulator.invocation.redirects,
			),
			prefix: accumulator.prefix,
			invocation: accumulator.invocation,
			semantic: createCommandSemantic(accumulator),
		},
		parserState: accumulator.parserState,
	};
}

function collectCommandParts(
	accumulator: SimpleCommandAccumulator,
): SimpleCommandAccumulator {
	const initial = {
		parts: accumulator,
		args: collectArray(accumulator.invocation.arguments),
		assignments: collectArray(accumulator.prefix.prefixAssignments),
		redirects: collectArray(accumulator.invocation.redirects),
	};

	return loop<typeof initial, SimpleCommandAccumulator>(initial, (progress) => {
		const current = {
			...progress.parts,
			invocation: {
				...progress.parts.invocation,
				arguments: [],
				redirects: [],
			},
			prefix: { ...progress.parts.prefix, prefixAssignments: [] },
			parserState: skipInlineTrivia(progress.parts.parserState),
		};
		const token = currentToken(current.parserState);

		if (
			current.parserState.control.stopped ||
			isCommandBoundary(token) ||
			token.kind === "comment"
		) {
			return done({
				...current,
				invocation: {
					...current.invocation,
					arguments: progress.args,
					redirects: progress.redirects,
				},
				prefix: { ...current.prefix, prefixAssignments: progress.assignments },
			});
		}

		const parts = readCommandPart(current, token);

		return again({
			parts,
			args: progress.args.concat(parts.invocation.arguments),
			assignments: progress.assignments.concat(parts.prefix.prefixAssignments),
			redirects: progress.redirects.concat(parts.invocation.redirects),
		});
	});
}

function readCommandPart(
	current: SimpleCommandAccumulator,
	token: Token,
): SimpleCommandAccumulator {
	if (isRedirectStart(current.parserState)) {
		return readRedirect(current);
	}

	if (
		token.kind === "word" ||
		startsProcessSubstitution(
			current.parserState.input.tokens,
			current.parserState.index,
		) ||
		(current.invocation.commandName !== null &&
			startsParenthesizedWord(
				current.parserState.input.tokens,
				current.parserState.index,
			))
	) {
		return readCommandWord(current, token);
	}

	return readUnexpectedToken(current, token);
}

function readRedirect(
	parts: SimpleCommandAccumulator,
): SimpleCommandAccumulator {
	const redirect = readRedirectNode(parts.parserState);

	return {
		...parts,
		parserState: redirect.parserState,
		span: { ...parts.span, syntaxEndIndex: redirect.syntaxEndIndex },
		invocation: {
			...parts.invocation,
			redirects: [...parts.invocation.redirects, redirect.node],
		},
	};
}

function readUnexpectedToken(
	parts: SimpleCommandAccumulator,
	token: Token,
): SimpleCommandAccumulator {
	const diagnosed = addDiagnostic({
		parserState: parts.parserState,
		kind: "unexpectedToken",
		message: `Unexpected token in simple command: ${token.value}`,
		tokens: [token],
	});
	const nextState = advanceState(diagnosed);

	return {
		...parts,
		parserState: nextState,
		span: { ...parts.span, syntaxEndIndex: nextState.index },
	};
}
