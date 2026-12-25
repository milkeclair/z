import { pushStack, type Stack, stackValues } from '../util/stack';
import type { HydratedAnalysis } from '../zshHydrator';
import type { AstNode, SimpleCommandNode } from '../zshParser/ast';
import { foldAst } from '../zshParser/astTraversal/fold';
import { observeArgumentUsage } from './argumentUsage';
import { collectDeclarations } from './declarationFacts';
import { type Declarations, emptyDeclarations } from './declarations';
import { formatDiagnostics } from './format';
import { syntaxDiagnostics } from './syntax';
import type { Diagnostics } from './type';
import { advanceScopes, recordUsage, scopeDiagnostics, type UsageScopes } from './usageScopes';

export type FileFacts = {
  readonly calls: readonly SimpleCommandNode[];
  readonly base: readonly Diagnostics[];
  readonly declarations: Declarations;
};

type FactsProgress = {
  readonly calls: Stack<SimpleCommandNode> | null;
  readonly scopes: UsageScopes;
  readonly declarations: Declarations;
};

function collectNodeFacts({
  previous,
  node,
  depth,
  uncertain,
}: {
  readonly previous: FactsProgress;
  readonly node: AstNode;
  readonly depth: number;
  readonly uncertain: boolean;
}): FactsProgress {
  const scopes = advanceScopes(previous.scopes, {
    definition: node.kind === 'functionDefinition' ? node : null,
    depth,
    uncertain,
  });
  const declared: FactsProgress =
    node.kind === 'simpleCommand'
      ? {
          calls: node.syntax.commandName ? pushStack(node, previous.calls) : previous.calls,
          declarations: collectDeclarations(node, previous.declarations),
          scopes,
        }
      : { ...previous, scopes };
  const usage = scopes.active?.value.usage;

  if (!usage) {
    return declared;
  }

  if (
    node.kind === 'word' ||
    node.kind === 'simpleCommand' ||
    node.kind === 'opaqueCommand' ||
    node.kind === 'unknown' ||
    node.kind === 'hereDocument'
  ) {
    return { ...declared, scopes: recordUsage(scopes, observeArgumentUsage(usage, node)) };
  }

  return declared;
}

export function collectFileFacts(analysis: HydratedAnalysis): FileFacts {
  const initial: FactsProgress = {
    calls: null,
    scopes: { active: null, reports: null, nextOrdinal: 0 },
    declarations: emptyDeclarations(),
  };
  const uncertain = analysis.diagnostics.parser.length > 0 || analysis.diagnostics.lexer.length > 0;
  const facts = foldAst(analysis.ast, {
    initial,
    reduce: (previous, node, depth) => ({
      accumulator: collectNodeFacts({ previous, node, depth, uncertain }),
    }),
  });
  const base: readonly Diagnostics[] = [
    ...formatDiagnostics({ tokens: analysis.tokens, eof: analysis.ast.eof.range.start }),
    ...scopeDiagnostics(facts.scopes),
    ...syntaxDiagnostics(analysis.diagnostics),
  ];

  return {
    calls: Array.from(stackValues(facts.calls)).toReversed(),
    base,
    declarations: facts.declarations,
  };
}
