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
	isParenthesizedWordStart,
	isProcessSubstitutionStart,
} from "../../word/composite/token";
import { createSimpleCommandSemantic } from "./semantic";
import type { SimpleCommandAccumulator } from "./types";
import { readSimpleCommandWord } from "./word";

export function parseSimpleCommand(
	parserState: ParseState,
): NodeResult<SimpleCommandNode> {
	const startState = skipTrivia(parserState);
	const accumulator = readSimpleCommandAccumulator({
		parserState: startState,
		startIndex: startState.index,
		syntaxEndIndex: startState.index,
		precommandModifiers: [],
		prefixAssignments: [],
		commandName: null,
		arguments: [],
		redirects: [],
	});
	const tokens = tokenSlice(
		accumulator.parserState,
		accumulator.startIndex,
		accumulator.syntaxEndIndex,
	);

	return {
		node: {
			kind: "simpleCommand",
			range: enclosingRange(
				rangeFromTokens(tokens, currentToken(accumulator.parserState).range),
				accumulator.redirects,
			),
			precommandModifiers: accumulator.precommandModifiers,
			prefixAssignments: accumulator.prefixAssignments,
			commandName: accumulator.commandName,
			arguments: accumulator.arguments,
			redirects: accumulator.redirects,
			semantic: createSimpleCommandSemantic(accumulator),
		},
		parserState: accumulator.parserState,
	};
}

function readSimpleCommandAccumulator(
	accumulator: SimpleCommandAccumulator,
): SimpleCommandAccumulator {
	const initial = {
		parts: accumulator,
		args: collectArray(accumulator.arguments),
		assignments: collectArray(accumulator.prefixAssignments),
		redirects: collectArray(accumulator.redirects),
	};

	return loop<typeof initial, SimpleCommandAccumulator>(initial, (progress) => {
		const current = {
			...progress.parts,
			arguments: [],
			prefixAssignments: [],
			redirects: [],
			parserState: skipInlineTrivia(progress.parts.parserState),
		};
		const token = currentToken(current.parserState);

		if (
			current.parserState.stopped ||
			isCommandBoundary(token) ||
			token.kind === "comment"
		) {
			return done({
				...current,
				arguments: progress.args,
				prefixAssignments: progress.assignments,
				redirects: progress.redirects,
			});
		}

		const parts = readNextCommandPart(current, token);

		return again({
			parts,
			args: progress.args.concat(parts.arguments),
			assignments: progress.assignments.concat(parts.prefixAssignments),
			redirects: progress.redirects.concat(parts.redirects),
		});
	});
}

function readNextCommandPart(
	current: SimpleCommandAccumulator,
	token: Token,
): SimpleCommandAccumulator {
	if (isRedirectStart(current.parserState)) {
		return readRedirect(current);
	}

	if (
		token.kind === "word" ||
		isProcessSubstitutionStart(
			current.parserState.tokens,
			current.parserState.index,
		) ||
		(current.commandName !== null &&
			isParenthesizedWordStart(
				current.parserState.tokens,
				current.parserState.index,
			))
	) {
		return readSimpleCommandWord(current, token);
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
		syntaxEndIndex: redirect.syntaxEndIndex,
		redirects: [...parts.redirects, redirect.node],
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
		syntaxEndIndex: nextState.index,
	};
}
