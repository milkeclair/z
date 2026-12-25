export type AnalysisScope =
  | { readonly kind: 'full' }
  | { readonly kind: 'incremental'; readonly changedPaths: readonly string[] };

export type PendingAnalysis = {
  readonly since: number;
  readonly scope: AnalysisScope;
};

type AnalysisRequest = {
  readonly scope: AnalysisScope;
  readonly now: number;
};

function mergeScopes(previous: AnalysisScope | undefined, requested: AnalysisScope): AnalysisScope {
  if (requested.kind === 'full' || previous?.kind === 'full') {
    return { kind: 'full' };
  }

  return {
    kind: 'incremental',
    changedPaths: [...new Set([...(previous?.changedPaths ?? []), ...requested.changedPaths])],
  };
}

const quietPeriodMs = 50;
const maxWaitMs = 200;

export function planAnalysis(
  previous: PendingAnalysis | null,
  request: AnalysisRequest,
): { readonly pending: PendingAnalysis; readonly delayMs: number } {
  const pending: PendingAnalysis = {
    since: previous?.since ?? request.now,
    scope: mergeScopes(previous?.scope, request.scope),
  };
  const delayMs = Math.max(0, Math.min(quietPeriodMs, pending.since + maxWaitMs - request.now));

  return { pending, delayMs };
}
