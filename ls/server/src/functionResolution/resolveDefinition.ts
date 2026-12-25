import { pathToFileURL } from 'node:url';
import type { FunctionTargets } from '../refreshFunctions/target';
import { literalWord } from '../shellSemantics/literalWord';
import type { ZshFileHydration } from '../zshHydrator';
import type { FunctionDefinitionNode } from '../zshParser/ast';
import { resolveFunction } from './resolve';

export type CallScope = {
  readonly file: ZshFileHydration;
  readonly offset: number;
};

/** 埋め込みコードやworkspace外の定義はローカルに保ち、workspaceの参照先には追加しない。 */
function localDefinitions(
  files: ReadonlyMap<string, ZshFileHydration>,
  file: ZshFileHydration,
): ReadonlyMap<string, readonly FunctionDefinitionNode[]> {
  if (files.get(file.file) === file) {
    return new Map();
  }

  const named = file.definitions.flatMap((definition) =>
    definition.syntax.header.names.flatMap((word) => {
      const name = literalWord(word);

      return name ? [{ name, definition }] : [];
    }),
  );
  const grouped = Map.groupBy(named, (reference) => reference.name);

  return new Map(
    Array.from(
      grouped,
      ([name, references]): readonly [string, readonly FunctionDefinitionNode[]] => [
        name,
        references.map((reference) => reference.definition),
      ],
    ),
  );
}

/** 既存の前方参照の動作を保ちながら、直前にある最も近い定義を優先する。 */
function localDefinition(
  definitions: ReadonlyMap<string, readonly FunctionDefinitionNode[]>,
  name: string,
  offset: number,
) {
  const candidates = definitions.get(name) ?? [];

  return (
    candidates.findLast((definition) => definition.range.start.offset <= offset) ?? candidates[0]
  );
}

export type TargetResolver = (name: string, offset: number) => FunctionDefinitionNode | undefined;

/** ローカル、外側のコード、workspaceの順に同じ名前を解決する。 */
export function createDefinitionResolver({
  files,
  targets,
  file,
  scopes,
}: {
  readonly files: ReadonlyMap<string, ZshFileHydration>;
  readonly targets: FunctionTargets;
  readonly file: ZshFileHydration;
  readonly scopes: readonly CallScope[];
}): TargetResolver {
  const local = localDefinitions(files, file);
  const inherited = scopes.map((scope) => ({
    offset: scope.offset,
    definitions: localDefinitions(files, scope.file),
  }));
  const origin = scopes.at(-1);
  const uri = pathToFileURL((origin?.file ?? file).sourceFile).href;

  return (name, offset) => {
    const direct = localDefinition(local, name, offset);

    if (direct) {
      return direct;
    }

    for (const scope of inherited) {
      const target = localDefinition(scope.definitions, name, scope.offset);

      if (target) {
        return target;
      }
    }

    return resolveFunction({
      projectTargets: targets,
      name,
      location: {
        uri,
        offset: origin?.offset ?? offset,
      },
    })?.definition;
  };
}
