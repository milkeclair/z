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
  const definitionFiles = uniqueDefinitionFiles(files);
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

/** 同じ原文が複数の索引に含まれる場合は、先に指定した所属を優先する。 */
function uniqueDefinitionFiles(files: Iterable<ZshFileHydration>): readonly ZshFileHydration[] {
  const seen = new Set<string>();
  const definitions: ZshFileHydration[] = [];

  for (const file of files) {
    if (seen.has(file.sourceFile)) {
      continue;
    }

    seen.add(file.sourceFile);

    if (file.indexes.definitions.some((definition) => definition.syntax.header.names.length > 0)) {
      definitions.push(file);
    }
  }

  return definitions;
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
