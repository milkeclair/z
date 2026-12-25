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
    readonly program: FunctionScope | undefined;
    readonly names: ReadonlySet<string>;
  };

  const initial: Names = {
    program: scopes.program,
    names: unionValues(makeSet(targets.keys()), scopes.targets?.keys() ?? []),
  };

  return loop<Names, ReadonlySet<string>>(initial, (current) =>
    current.program
      ? again({
          program: current.program.parent,
          names: unionValues(current.names, current.program.targets.keys()),
        })
      : done(new Set(current.names)),
  );
}
