import { again } from "../../../../util/again";
import { collectArray } from "../../../../util/collectArray";
import { done } from "../../../../util/done";
import { loop } from "../../../../util/loop";
import type { Token } from "../../../lexer";
import { areAdjacentTokens } from "../../areAdjacentTokens";
import { readFollowingExpansion } from "./expansion";
import { nestedOperatorEnd } from "./nestedOperatorEnd";
import { startsProcessSubstitution } from "./startsProcessSubstitution";

type TokenReadResult = {
	readonly tokens: readonly Token[];
	readonly nextIndex: number;
};

type TokenSegment = TokenReadResult & {
	readonly finished?: true;
};

function readWordSegment(
	tokens: readonly Token[],
	index: number,
): TokenSegment | null {
	const token = tokens[index];

	if (!token) {
		return null;
	}

	if (startsProcessSubstitution(tokens, index)) {
		const end =
			nestedOperatorEnd({
				tokens,
				index: index + 1,

				startOperatorKind: "leftParen",
			}) ?? Math.max(index + 1, tokens.length - 2);

		return { tokens: tokens.slice(index, end + 1), nextIndex: end + 1 };
	}

	if (token.metadata.operatorKind === "leftParen") {
		const end = nestedOperatorEnd({
			tokens,
			index,

			startOperatorKind: "leftParen",
		});

		return end === null
			? null
			: { tokens: tokens.slice(index, end + 1), nextIndex: end + 1 };
	}

	if (token.kind !== "word") {
		return null;
	}

	return extendWord({ tokens, index, token });
}

export function readWordTokens({
	tokens,
	index,
	collected,
}: {
	readonly tokens: readonly Token[];
	readonly index: number;
	readonly collected: readonly Token[];
}): TokenReadResult {
	const initial = { index, parts: collectArray(collected) };

	return loop<typeof initial, TokenReadResult>(initial, (progress) => {
		const segment = readWordSegment(tokens, progress.index);

		if (!segment) {
			return done({ tokens: progress.parts, nextIndex: progress.index });
		}

		const parts = progress.parts.concat(segment.tokens);
		const previous = parts.at(-1);
		const next = tokens[segment.nextIndex];
		const adjacent = previous && next && areAdjacentTokens(previous, next);
		const continued =
			next?.kind === "word" ||
			startsProcessSubstitution(tokens, segment.nextIndex);

		return !segment.finished && adjacent && continued
			? again({ index: segment.nextIndex, parts })
			: done({ tokens: parts, nextIndex: segment.nextIndex });
	});
}

function extendWord({
	tokens,
	index,
	token,
}: {
	readonly tokens: readonly Token[];
	readonly index: number;
	readonly token: Token;
}): TokenSegment | null {
	const expansion = readFollowingExpansion(tokens, index);
	const next = tokens[index + 1];

	if (expansion) {
		return {
			tokens: [token, ...expansion.tokens],
			nextIndex: expansion.endIndex + 1,
		};
	}

	if (
		next &&
		areAdjacentTokens(token, next) &&
		(next.metadata.operatorKind === "leftParen" ||
			next.metadata.operatorKind === "leftBrace")
	) {
		const parenKind = token.value.endsWith("=") ? "arrayParen" : "patternParen";
		const brace = next.metadata.operatorKind === "leftBrace";
		const end = nestedOperatorEnd({
			tokens,
			index: index + 1,

			lexicalKind: brace ? "brace" : parenKind,
			startOperatorKind: brace ? "leftBrace" : "leftParen",
		});

		return end === null
			? { tokens: [token], nextIndex: index + 1, finished: true }
			: { tokens: tokens.slice(index, end + 1), nextIndex: end + 1 };
	}

	return next?.metadata.operatorKind === "conditionEnd" &&
		areAdjacentTokens(token, next)
		? { tokens: [token, next], nextIndex: index + 2 }
		: { tokens: [token], nextIndex: index + 1 };
}
