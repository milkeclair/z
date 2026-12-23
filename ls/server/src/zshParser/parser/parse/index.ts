import type { FileNode } from "../../ast";
import type { Token } from "../../lexer";
import type { ParserDiagnostic } from "../diagnostic";
import { createEofNode } from "../eof";
import { parseList } from "../list";
import { rangeFromTokens } from "../range";
import type { ParseOptions } from "../state";
import { createParseState } from "../state";
import type { ParseStateOptions } from "../state/types";

export type ParseResult = {
	readonly ast: FileNode;
	readonly tokens: readonly Token[];
	readonly diagnostics: readonly ParserDiagnostic[];
};

export function parse(
	tokens: readonly Token[],
	options: ParseOptions = {},
): ParseResult {
	return parseWithContext(tokens, options);
}

export function parseWithContext(
	tokens: readonly Token[],
	options: ParseStateOptions,
): ParseResult {
	const parserState = createParseState(tokens, options);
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

export type { ParseOptions, ParserDiagnostic };

function isFileEnd(token: Token): boolean {
	return token.kind === "eof";
}
