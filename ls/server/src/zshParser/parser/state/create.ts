import type { SourcePosition, Token } from "../../lexer";
import { createCommentContext } from "../comment/createCommentContext";
import { ZeroPosition } from "../range";
import { DefaultNestingLimit } from "./nesting";
import type { ParseState, ParseStateOptions } from "./types";

const Empty = "";

export function createParseState({
	tokens,
	options,
	parseSubstitution,
}: {
	readonly tokens: readonly Token[];
	readonly options: ParseStateOptions;
	readonly parseSubstitution: ParseState["input"]["parseSubstitution"];
}): ParseState {
	const nesting = options.nesting ?? { depth: 0, limit: DefaultNestingLimit };

	if (
		!Number.isSafeInteger(nesting.depth) ||
		nesting.depth < 0 ||
		!Number.isSafeInteger(nesting.limit) ||
		nesting.limit < 1
	) {
		throw new RangeError(
			"Parser nesting depth and limit must be non-negative/positive safe integers",
		);
	}

	const sourceFile = options.sourceFile ?? tokens[0]?.sourceFile ?? Empty;
	const normalized = normalizeTokens(tokens, sourceFile);
	const eof =
		normalized[normalized.length - 1] ??
		createEofToken(sourceFile, ZeroPosition);

	return {
		control: { nesting, stopped: false },
		comments: createCommentContext(normalized, options.comments),
		input: { parseSubstitution, tokens: normalized, sourceFile, eof },
		index: 0,
		diagnostics: [],
	};
}

function normalizeTokens(
	tokens: readonly Token[],
	sourceFile: string,
): readonly Token[] {
	const last = tokens[tokens.length - 1];

	if (last?.kind === "eof") {
		return tokens;
	} else {
		return [
			...tokens,
			createEofToken(sourceFile, last?.range.end ?? ZeroPosition),
		];
	}
}

function createEofToken(sourceFile: string, position: SourcePosition): Token {
	return {
		kind: "eof",
		value: Empty,
		sourceFile,
		range: {
			start: position,
			end: position,
		},
		metadata: { quoted: false, quoteKind: "none", operatorKind: undefined },
	};
}
