import { again, done, loop } from '../util/loop';
import { pushStack, type Stack, stackValues } from '../util/stack';
import { classMethodAt } from '../zshHydrator/classMethodAt';
import type { ClassFileHydration } from '../zshHydrator/contracts';
import { documentationOf } from '../zshHydrator/documentationOf';
import type { AstNode, FunctionDefinitionNode } from '../zshParser/ast';
import { type ArgumentUsage, observeArgumentUsage } from './argumentUsage';
import type { Diagnostics } from './type';
import { unusedArguments } from './unusedArguments';

type Scope = {
  readonly definition: FunctionDefinitionNode;
  readonly depth: number;
  readonly ordinal: number;
  readonly usage: ArgumentUsage | null;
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
    const diagnostics = usage ? unusedArguments(definition, usage) : [];

    return again({
      ...current,
      active: current.active.next,
      reports: diagnostics.length
        ? pushStack({ ordinal, diagnostics }, current.reports)
        : current.reports,
    });
  });
}

/** 新しい関数定義を使用状況の追跡対象に追加する。 */
function openScope(
  closed: UsageScopes,
  entry: {
    readonly definition: FunctionDefinitionNode;
    readonly depth: number;
    readonly uncertain: boolean;
  },
): UsageScopes {
  const parameters = documentationOf(entry.definition)?.parameters;
  const tracked: ArgumentUsage = entry.uncertain
    ? { kind: 'uncertain' }
    : { kind: 'tracked', reads: null };

  return {
    ...closed,
    nextOrdinal: closed.nextOrdinal + 1,
    active: pushStack(
      {
        definition: entry.definition,
        depth: entry.depth,
        ordinal: closed.nextOrdinal,
        usage: parameters?.length ? tracked : null,
      },
      closed.active,
    ),
  };
}

function recordUsage(scopes: UsageScopes, usage: ArgumentUsage): UsageScopes {
  if (!scopes.active || scopes.active.value.usage === usage) {
    return scopes;
  }

  return {
    ...scopes,
    active: pushStack({ ...scopes.active.value, usage }, scopes.active.next),
  };
}

/** 入れ子の解析終了順に関係なく、関数の開始順で診断を返す。 */
function scopeDiagnostics(scopes: UsageScopes): readonly Diagnostics[] {
  const completed = closeScopes(scopes, -1);

  return Array.from(stackValues(completed.reports))
    .toSorted((left, right) => left.ordinal - right.ordinal)
    .flatMap((report) => report.diagnostics);
}

function createScopes(): UsageScopes {
  return { active: null, reports: null, nextOrdinal: 0 };
}

/** ASTの訪問ごとにスコープ境界と使用状況を同時に更新し、内部のスタックを呼び出し元へ委ねない。 */
function observeScopes(
  scopes: UsageScopes,
  {
    node,
    depth,
    uncertain,
    classes,
  }: {
    readonly classes?: ClassFileHydration;
    readonly node: AstNode;
    readonly depth: number;
    readonly uncertain: boolean;
  },
): UsageScopes {
  const closed = closeScopes(scopes, depth);
  const entered =
    node.kind === 'functionDefinition'
      ? openScope(closed, { definition: node, depth, uncertain })
      : closed;
  const usage = entered.active?.value.usage;

  if (
    usage &&
    classes &&
    classMethodAt({
      classes,
      scope: entered.active?.value.definition ?? null,
      offset: node.range.start.offset,
    })
  ) {
    return entered;
  }

  return usage ? recordUsage(entered, observeArgumentUsage(usage, node)) : entered;
}

export const UsageScopes = {
  create: createScopes,
  observe: observeScopes,
  diagnostics: scopeDiagnostics,
};
