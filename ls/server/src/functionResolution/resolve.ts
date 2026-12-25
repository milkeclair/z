import { pathToFileURL } from 'node:url';
import type { FunctionTarget, FunctionTargets } from '../refreshFunctions/target';
import { again, done, loop } from '../util/loop';
import type { FunctionScope, LookupScopes } from './scope';

function closest(candidates: readonly FunctionTarget[], offset: number): FunctionTarget | null {
  return (
    candidates.findLast((target) => target.nameNode.range.start.offset <= offset) ??
    candidates[0] ??
    null
  );
}

export function resolveFunction(
  targets: FunctionTargets,
  name: string,
  location: LookupScopes & { readonly sourceFile: string; readonly offset: number },
): FunctionTarget | null {
  type Search = {
    readonly program: FunctionScope | undefined;
    readonly offset: number;
  };

  return loop<Search, FunctionTarget | null>(
    { program: location.program, offset: location.offset },
    (current) => {
      if (current.program) {
        const local = closest(current.program.targets.get(name) ?? [], current.offset);

        return local
          ? done(local)
          : again({
              program: current.program.parent,
              offset: current.program.word.range.start.offset,
            });
      }

      const own = closest(location.targets?.get(name) ?? [], current.offset);

      if (own) {
        return done(own);
      }

      const candidates = targets.get(name) ?? [];
      const uri = pathToFileURL(location.sourceFile).href;
      const local = candidates.filter((candidate) => candidate.uri === uri);

      return done(closest(local, current.offset) ?? candidates[0] ?? null);
    },
  );
}
