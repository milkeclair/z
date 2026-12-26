import type { FileNode, FunctionDefinitionNode } from '../zshParser/ast';
import { findAll } from '../zshParser/astTraversal/findAll';
import type { QueryContext } from '../zshParser/astTraversal/query';
import { createQueryContext } from '../zshParser/astTraversal/query';
import type { LexerDiagnostic, Token } from '../zshParser/lexer';
import { Lexer } from '../zshParser/lexer';
import type { ParserDiagnostic } from '../zshParser/parser';
import { Parser } from '../zshParser/parser';
import { type ClassFileHydration, ClassHydration } from './classes';
import type { HydrationOptions } from './directive';
import type { HydrationDiagnostic } from './documentation';
import { documentationOf } from './documentationOf';
import { hydrateAst } from './hydrate';

export type AnalysisDiagnostics = {
  readonly lexer: readonly LexerDiagnostic[];
  readonly parser: readonly ParserDiagnostic[];
  readonly documentation: readonly HydrationDiagnostic[];
};

export type HydratedAnalysis = {
  readonly ast: FileNode;
  readonly tokens: readonly Token[];
  readonly diagnostics: AnalysisDiagnostics;
};

export type ZshFileHydration = {
  readonly sourceFile: string;
  readonly file: string;
  readonly analysis: HydratedAnalysis;
  readonly indexes: {
    readonly definitions: readonly FunctionDefinitionNode[];
    readonly classes: ClassFileHydration;
    readonly query: QueryContext;
  };
};

export function hydrateZshFile({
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
  const ast = hydrateAst({
    ast: parsed.ast,
    source: content,
    options,
    definitions: parsedDefinitions,
  });
  const definitions = ast === parsed.ast ? parsedDefinitions : findAll(ast, 'functionDefinition');

  return {
    sourceFile,
    file,
    analysis: {
      ast,
      tokens: parsed.tokens,
      diagnostics: {
        lexer: lexed.diagnostics,
        parser: parsed.diagnostics,
        documentation: definitions.flatMap((node) => documentationOf(node)?.diagnostics ?? []),
      },
    },
    indexes: {
      definitions,
      classes: ClassHydration.fromAst(ast, definitions),
      query: createQueryContext(ast, definitions),
    },
  };
}
