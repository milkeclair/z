import { DiagnosticSeverity } from 'vscode-languageserver/node';
import { protocolRange } from '../protocol/range';
import { pushStack, type Stack, stackInsertionOrder } from '../util/stack';
import type { HydratedAnalysis, ZshFileHydration } from '../zshHydrator/fileHydration';
import type { AstNode, SimpleCommandNode } from '../zshParser/ast';
import { foldAst } from '../zshParser/astTraversal/fold';
import { ClassContracts } from './classContracts';
import { declarationFacts } from './declarationFacts';
import { type DeclarationFact, type Declarations, materializeDeclarations } from './declarations';
import { formatDiagnostics } from './format';
import { syntaxDiagnostics } from './syntax';
import type { Diagnostics } from './type';
import { UsageScopes } from './usageScopes';

export type FileFacts = {
  readonly calls: readonly SimpleCommandNode[];
  readonly base: readonly Diagnostics[];
  readonly declarations: Declarations;
};

type FactsProgress = {
  readonly calls: Stack<SimpleCommandNode> | null;
  readonly scopes: UsageScopes;
  readonly declarations: Stack<readonly DeclarationFact[]> | null;
};

type NodeFactsInput = {
  readonly previous: FactsProgress;
  readonly node: AstNode;
  readonly depth: number;
  readonly uncertain: boolean;
  readonly classes?: ZshFileHydration['indexes']['classes'];
};

function collectNodeFacts({
  previous,
  node,
  depth,
  uncertain,
  classes,
}: NodeFactsInput): FactsProgress {
  const declarations = node.kind === 'simpleCommand' ? declarationFacts(node.syntax) : [];

  return {
    calls:
      node.kind === 'simpleCommand' && node.syntax.commandName
        ? pushStack(node, previous.calls)
        : previous.calls,
    declarations: declarations.length
      ? pushStack(declarations, previous.declarations)
      : previous.declarations,
    scopes: UsageScopes.observe(previous.scopes, { node, depth, uncertain, classes }),
  };
}

export function collectFileFacts(analysis: HydratedAnalysis, file?: ZshFileHydration): FileFacts {
  const initial: FactsProgress = {
    calls: null,
    scopes: UsageScopes.create(),
    declarations: null,
  };
  const uncertain = analysis.diagnostics.parser.length > 0 || analysis.diagnostics.lexer.length > 0;
  const facts = foldAst(analysis.ast, {
    initial,
    reduce: (previous, { node, depth }) => ({
      accumulator: collectNodeFacts({
        previous,
        node,
        depth,
        uncertain,
        classes: file?.indexes.classes,
      }),
    }),
  });
  const base: readonly Diagnostics[] = [
    ...formatDiagnostics({ tokens: analysis.tokens, eof: analysis.ast.syntax.eof.range.start }),
    ...UsageScopes.diagnostics(facts.scopes),
    ...syntaxDiagnostics(analysis.diagnostics),
    ...(!uncertain && file
      ? file.indexes.definitions.flatMap((definition) =>
          ClassContracts.invalidOwnerParameters(file, definition).map(
            ({ syntax }): Diagnostics => ({
              severity: DiagnosticSeverity.Error,
              code: 'class-owner-contract',
              range: protocolRange(syntax.markerRange),
              source: 'z-ls',
              message: 'An owner parameter must be moved on every returning path.',
            }),
          ),
        )
      : []),
  ];

  return {
    calls: stackInsertionOrder(facts.calls),
    base,
    declarations: materializeDeclarations(stackInsertionOrder(facts.declarations).flat()),
  };
}
