import type { FileNode, FunctionDefinitionNode } from '../zshParser/ast';
import { findAll } from '../zshParser/astTraversal/findAll';
import type { QueryContext } from '../zshParser/astTraversal/query';
import { createQueryContext } from '../zshParser/astTraversal/query';
import type { LexerDiagnostic, Token } from '../zshParser/lexer';
import { Lexer } from '../zshParser/lexer';
import type { ParserDiagnostic } from '../zshParser/parser';
import { Parser } from '../zshParser/parser';
import type { HydrationOptions } from './directive';
import type { HydrationDiagnostic } from './documentation';
import { documentationOf, hydrateAst } from './hydrate';

export type HydratedFunction = {
  readonly name: string;
  readonly definition: FunctionDefinitionNode;
};

export type AnalysisDiagnostics = {
  readonly lexer: readonly LexerDiagnostic[];
  readonly parser: readonly ParserDiagnostic[];
  readonly documentation: readonly HydrationDiagnostic[];
};

export type ZshFileHydration = {
  readonly sourceFile: string;
  readonly file: string;
  readonly ast: FileNode;
  readonly tokens: readonly Token[];
  readonly functions: readonly HydratedFunction[];
  readonly query: QueryContext;
  readonly diagnostics: AnalysisDiagnostics;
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
  const parsedDefinitions = findAll(parsed.ast, 'functionDefinition');
  const ast = hydrateAst(parsed.ast, content, options, parsedDefinitions);
  const definitions = ast === parsed.ast ? parsedDefinitions : findAll(ast, 'functionDefinition');

  return {
    sourceFile,
    file,
    ast,
    tokens: parsed.tokens,
    query: createQueryContext(ast, definitions),
    functions: definitions.flatMap((definition) =>
      definition.syntax.header.names.map((word) => ({ name: word.raw, definition })),
    ),
    diagnostics: {
      lexer: lexed.diagnostics,
      parser: parsed.diagnostics,
      documentation: definitions.flatMap((node) => documentationOf(node)?.diagnostics ?? []),
    },
  };
}
