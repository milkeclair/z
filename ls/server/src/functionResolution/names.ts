import type { FunctionTargets } from '../refreshFunctions/target';
import { makeSet, unionValues } from '../util/collections';
import { again, done, loop } from '../util/loop';
import type { FunctionScope, LookupScopes } from './scope';

/** 内側のローカルな名前を候補へ加え、公開索引は変更しない。 */
export function candidateNames(
  targets: FunctionTargets,
  scopes: LookupScopes,
): ReadonlySet<string> {
  type Names = {
    readonly scope: FunctionScope | undefined;
    readonly names: ReadonlySet<string>;
  };

  const initial: Names = {
    scope: scopes.scope,
    names: unionValues(makeSet(targets.keys()), scopes.documentTargets?.keys() ?? []),
  };

  return loop<Names, ReadonlySet<string>>(initial, (current) =>
    current.scope
      ? again({
          scope: current.scope.parent,
          names: unionValues(current.names, current.scope.targets.keys()),
        })
      : done(new Set(current.names)),
  );
}
