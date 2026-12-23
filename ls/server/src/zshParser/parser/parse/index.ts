import type { FileNode } from "../../ast";
import type { Token } from "../../lexer";
import type { ParserDiagnostic } from "../diagnostic";
import type { ParseOptions } from "../state";
import { parseWithContext } from "./parseWithContext";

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

export type { ParseOptions, ParserDiagnostic };
