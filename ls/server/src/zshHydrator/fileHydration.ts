import type {
	FileNode,
	FunctionDefinitionNode,
	QueryContext,
} from "../zshParser/ast";
import { createQueryContext, findAll } from "../zshParser/ast";
import type { LexerDiagnostic, Token } from "../zshParser/lexer";
import { Lexer } from "../zshParser/lexer";
import type { ParserDiagnostic } from "../zshParser/parser";
import { Parser } from "../zshParser/parser";
import type { HydrationOptions } from "./directive";
import type { HydrationDiagnostic } from "./documentation";
import { documentationOf, hydrateAst } from "./hydrate";

export type HydratedFunction = {
	readonly name: string;
	readonly definition: FunctionDefinitionNode;
};

export type ZshFileHydration = {
	readonly origin: { readonly sourceFile: string; readonly file: string };
	readonly syntax: {
		readonly ast: FileNode;
		readonly tokens: readonly Token[];
	};
	readonly index: {
		readonly functions: readonly HydratedFunction[];
		readonly query: QueryContext;
	};
	readonly diagnostics: {
		readonly lexerDiagnostics: readonly LexerDiagnostic[];
		readonly parserDiagnostics: readonly ParserDiagnostic[];
		readonly hydrationDiagnostics: readonly HydrationDiagnostic[];
	};
};

export function createZshFileHydration({
	sourceFile,
	file,
	content,
	options = {},
}: {
	readonly sourceFile: string;
	readonly file: string;
	readonly content: string;
	readonly options?: HydrationOptions;
}): ZshFileHydration {
	const lexed = Lexer.tokenize(content, { sourceFile });
	const parsed = Parser.parse(lexed.tokens, { sourceFile, path: sourceFile });
	const parsedDefinitions = findAll(parsed.ast, "functionDefinition");
	const ast = hydrateAst(parsed.ast, content, options, parsedDefinitions);
	const definitions =
		ast === parsed.ast ? parsedDefinitions : findAll(ast, "functionDefinition");

	return {
		origin: { sourceFile, file },
		syntax: { ast, tokens: parsed.tokens },
		index: {
			query: createQueryContext(ast, definitions),
			functions: definitions.flatMap((definition) =>
				definition.header.names.map((word) => ({ name: word.raw, definition })),
			),
		},
		diagnostics: {
			lexerDiagnostics: lexed.diagnostics,
			parserDiagnostics: parsed.diagnostics,
			hydrationDiagnostics: definitions.flatMap(
				(node) => documentationOf(node)?.diagnostics ?? [],
			),
		},
	};
}
