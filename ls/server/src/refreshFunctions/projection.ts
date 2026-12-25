import type { ZshFileHydration } from '../zshHydrator/fileHydration';
import { projectFileFunctions } from './projectFileFunctions';
import type { FunctionTarget, FunctionTargets } from './target';

export type FileFunctionProjections = ReadonlyMap<ZshFileHydration, FunctionTargets>;

type FunctionProjection = {
  readonly targets: FunctionTargets;
  readonly fileProjections: FileFunctionProjections;
};

/** 現在のファイル単位の変換結果を再利用し、hydratorの順序で候補を統合する。 */
export function projectFunctions(
  files: Iterable<ZshFileHydration>,
  previous: FunctionProjection,
): FunctionProjection {
  const definitionFiles = Iterator.from(files)
    .filter((file) =>
      file.indexes.definitions.some((definition) => definition.syntax.header.names.length > 0),
    )
    .toArray();
  const previousFiles = previous.fileProjections.keys();

  if (
    definitionFiles.length === previous.fileProjections.size &&
    definitionFiles.every((file) => file === previousFiles.next().value)
  ) {
    return previous;
  }

  const fileProjections = new Map<ZshFileHydration, FunctionTargets>();
  const targets = new Map<string, FunctionTarget[]>();

  for (const file of definitionFiles) {
    const projection = previous.fileProjections.get(file) ?? projectFileFunctions(file);
    fileProjections.set(file, projection);

    appendProjection(targets, projection);
  }

  return { targets, fileProjections };
}

/** ファイルごとの候補配列を変更せず、現在の索引へ順に加える。 */
function appendProjection(
  targets: Map<string, FunctionTarget[]>,
  projection: FunctionTargets,
): void {
  for (const [name, candidates] of projection) {
    const group = targets.get(name);

    if (group) {
      for (const candidate of candidates) {
        group.push(candidate);
      }
    } else {
      targets.set(name, [...candidates]);
    }
  }
}
