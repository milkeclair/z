import type {
	FileNode,
	FunctionDefinitionNode,
	QueryContext,
} from "../zshParser/ast";
import { createQueryContext } from "../zshParser/ast/traversal/createQueryContext";
import { findAll } from "../zshParser/ast/traversal/findAll";
import { Lexer, type LexerDiagnostic, type Token } from "../zshParser/lexer";
import { Parser, type ParserDiagnostic } from "../zshParser/parser";
import type { HydrationOptions } from "./directive";
import type { HydrationDiagnostic } from "./documentation";
import { documentationOf } from "./documentationOf";
import { hydrateAst } from "./hydrate";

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

export function hydrateFile({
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
	const parsedDefinitions = findAll({
		root: parsed.ast,
		kind: "functionDefinition",
	});
	const ast = hydrateAst({
		ast: parsed.ast,
		source: content,
		options,
		definitions: parsedDefinitions,
	});
	const definitions =
		ast === parsed.ast
			? parsedDefinitions
			: findAll({ root: ast, kind: "functionDefinition" });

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
