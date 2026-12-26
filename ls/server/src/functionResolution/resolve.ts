import type { FunctionTarget, FunctionTargets } from '../refreshFunctions/target';
import { again, done, loop } from '../util/loop';
import type { FunctionScope, LookupLocation } from './scope';

function closest(candidates: readonly FunctionTarget[], offset: number): FunctionTarget | null {
  return (
    candidates.findLast((target) => target.nameNode.range.start.offset <= offset) ??
    candidates[0] ??
    null
  );
}

type FunctionLookup = {
  readonly projectTargets: FunctionTargets;
  readonly name: string;
  readonly location: LookupLocation;
};

export function resolveFunction({
  projectTargets,
  name,
  location,
}: FunctionLookup): FunctionTarget | null {
  type Search = {
    readonly scope: FunctionScope | undefined;
    readonly offset: number;
  };

  return loop<Search, FunctionTarget | null>(
    { scope: location.scope, offset: location.offset },
    (current) => {
      if (current.scope) {
        const local = closest(current.scope.targets.get(name) ?? [], current.offset);

        return local
          ? done(local)
          : again({
              scope: current.scope.parent,
              offset: current.scope.offsetInParent,
            });
      }

      const own = closest(location.documentTargets?.get(name) ?? [], current.offset);

      if (own) {
        return done(own);
      }

      const candidates = projectTargets.get(name) ?? [];
      const nearest = candidates.findLast(
        (candidate) =>
          candidate.location.uri === location.uri &&
          candidate.nameNode.range.start.offset <= current.offset,
      );

      return done(
        nearest ??
          candidates.find((candidate) => candidate.location.uri === location.uri) ??
          candidates[0] ??
          null,
      );
    },
  );
}
