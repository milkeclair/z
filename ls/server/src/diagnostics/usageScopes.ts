import { again, done, loop } from '../util/loop';
import { pushStack, type Stack, stackValues } from '../util/stack';
import type { FunctionDefinitionNode } from '../zshParser/ast';
import { type ArgumentUsage, unusedArguments } from './argumentUsage';
import type { Diagnostics } from './type';

type Scope = {
  readonly definition: FunctionDefinitionNode;
  readonly depth: number;
  readonly ordinal: number;
  readonly usage: ArgumentUsage;
};

type ScopeReport = {
  readonly ordinal: number;
  readonly diagnostics: readonly Diagnostics[];
};

export type UsageScopes = {
  readonly active: Stack<Scope> | null;
  readonly reports: Stack<ScopeReport> | null;
  readonly nextOrdinal: number;
};

function closeScopes(scopes: UsageScopes, depth: number): UsageScopes {
  return loop(scopes, (current) => {
    if (!current.active || current.active.value.depth < depth) {
      return done(current);
    }

    const { definition, usage, ordinal } = current.active.value;
    const diagnostics = unusedArguments(definition, usage);

    return again({
      ...current,
      active: current.active.next,
      reports: diagnostics.length
        ? pushStack({ ordinal, diagnostics }, current.reports)
        : current.reports,
    });
  });
}

/** 構文順の深さに従ってスコープを終了し、必要なら新しい関数へ入る。 */
export function advanceScopes(
  scopes: UsageScopes,
  entry: {
    readonly definition: FunctionDefinitionNode | null;
    readonly depth: number;
    readonly uncertain: boolean;
  },
): UsageScopes {
  const closed = closeScopes(scopes, entry.depth);

  if (!entry.definition) {
    return closed;
  }

  return {
    ...closed,
    nextOrdinal: closed.nextOrdinal + 1,
    active: pushStack(
      {
        definition: entry.definition,
        depth: entry.depth,
        ordinal: closed.nextOrdinal,
        usage: { positions: new Set(), names: new Set(), all: false, uncertain: entry.uncertain },
      },
      closed.active,
    ),
  };
}

export function recordUsage(scopes: UsageScopes, usage: ArgumentUsage): UsageScopes {
  if (!scopes.active || scopes.active.value.usage === usage) {
    return scopes;
  }

  return {
    ...scopes,
    active: pushStack({ ...scopes.active.value, usage }, scopes.active.next),
  };
}

/** 入れ子の解析終了順に関係なく、関数の開始順で診断を返す。 */
export function scopeDiagnostics(scopes: UsageScopes): readonly Diagnostics[] {
  const completed = closeScopes(scopes, -1);

  return Array.from(stackValues(completed.reports))
    .toSorted((left, right) => left.ordinal - right.ordinal)
    .flatMap((report) => report.diagnostics);
}
