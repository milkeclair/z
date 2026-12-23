import { again, done, loop } from "../../../../util/loop";
import type { Token } from "../../../lexer";
import type { ParseState } from "../../state";
import { currentToken } from "../../state";
import { isAssignmentPrefix } from "../../word";

const FunctionKeyword = "function";

export function startsFunctionDefinition(parserState: ParseState): boolean {
	const token = currentToken(parserState);

	if (isFunctionKeyword(token)) {
		return true;
	} else {
		return shellHeaderEnd(parserState.input.tokens, parserState.index) !== null;
	}
}

export function isFunctionKeyword(token: Token): boolean {
	return (
		token.kind === "word" &&
		!token.metadata.quoted &&
		token.value === FunctionKeyword
	);
}

function shellHeaderEnd(
	tokens: readonly Token[],
	startIndex: number,
): number | null {
	const names = readNamePreview({
		tokens,
		index: startIndex,
		count: 0,
	});

	if (names.count === 0) {
		return null;
	} else {
		const openIndex = nextInlineSyntax(tokens, names.index);
		const openParen = tokens[openIndex];

		if (openParen?.metadata.operatorKind !== "leftParen") {
			return null;
		} else {
			const closeIndex = nextInlineSyntax(tokens, openIndex + 1);
			const closeParen = tokens[closeIndex];

			if (closeParen?.metadata.operatorKind === "rightParen") {
				return closeIndex;
			} else {
				return null;
			}
		}
	}
}

function readNamePreview({
	tokens,
	index,
	count,
}: {
	readonly tokens: readonly Token[];
	readonly index: number;
	readonly count: number;
}): {
	readonly count: number;
	readonly index: number;
} {
	const initial = { index: nextInlineSyntax(tokens, index), count };

	return loop(initial, (current) => {
		const token = tokens[current.index];

		return token && resemblesFunctionName(token)
			? again({
					index: nextInlineSyntax(tokens, current.index + 1),
					count: current.count + 1,
				})
			: done(current);
	});
}

function resemblesFunctionName(token: Token): boolean {
	return (
		token.kind === "word" &&
		!isFunctionKeyword(token) &&
		!isAssignmentPrefix(token.value)
	);
}

function nextInlineSyntax(tokens: readonly Token[], index: number): number {
	return loop(index, (cursor) =>
		tokens[cursor]?.kind === "whitespace" ||
		tokens[cursor]?.kind === "continuation"
			? again(cursor + 1)
			: done(cursor),
	);
}
