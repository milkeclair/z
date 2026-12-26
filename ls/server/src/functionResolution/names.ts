import type { FunctionTargets } from '../refreshFunctions/target';
import { again, done, loop } from '../util/loop';
import type { LookupScopes } from './scope';

/** 候補名は新しく構築する集合にだけ加え、プロジェクトや内側の索引には変更を加えない。 */
export function candidateNames(
  projectTargets: FunctionTargets,
  scopes: LookupScopes,
): ReadonlySet<string> {
  const names = new Set(projectTargets.keys());

  for (const name of scopes.documentTargets?.keys() ?? []) {
    names.add(name);
  }

  return loop(scopes.scope, (scope) => {
    if (!scope) {
      return done(names);
    }

    for (const name of scope.targets.keys()) {
      names.add(name);
    }

    return again(scope.parent);
  });
}
