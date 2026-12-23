import type { Token } from "../../lexer";
import { createEofNode } from "../eof";
import { parseList } from "../list";
import { rangeFromTokens } from "../rangeFromTokens";
import { createParseState } from "../state/create";
import type { ParseStateOptions } from "../state/types";
import type { ParseResult } from "./index";

export function parseWithContext(
	tokens: readonly Token[],
	options: ParseStateOptions,
): ParseResult {
	const parserState = createParseState({
		tokens,
		options,
		parseSubstitution: parseWithContext,
	});
	const bodyResult = parseList(parserState, isFileEnd);
	const eof = createEofNode(bodyResult.parserState.input.eof);
	const allTokens = bodyResult.parserState.input.tokens;
	const fileRange = rangeFromTokens(allTokens, eof.range);

	return {
		ast: {
			kind: "file",
			range: fileRange,
			source: { path: options.path ?? parserState.input.sourceFile, eof },
			body: bodyResult.node,
			comments: bodyResult.parserState.comments.comments,
		},
		tokens: allTokens,
		diagnostics: bodyResult.parserState.diagnostics,
	};
}

function isFileEnd(token: Pick<Token, "kind">): boolean {
	return token.kind === "eof";
}
