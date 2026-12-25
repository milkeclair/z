import { pathToFileURL } from 'node:url';
import { literalWord } from '../shellSemantics/literalWord';
import type { FunctionDocumentation, ZshFileHydration, ZshHydrator } from '../zshHydrator';
import { documentationOf } from '../zshHydrator';
import type { FunctionDocumentationView } from './functionInfo';
import type { FunctionTarget, FunctionTargets } from './target';

export type FileFunctionProjections = ReadonlyMap<ZshFileHydration, FunctionTargets>;

type FunctionProjection = {
  readonly targets: FunctionTargets;
  readonly fileProjections: FileFunctionProjections;
};

/** 現在のファイル単位の変換結果を再利用し、hydratorの順序で候補を統合する。 */
export function projectFunctions(
  hydrator: ZshHydrator,
  previous: FunctionProjection,
): FunctionProjection {
  const files = [...hydrator.files.values()].filter((entry) =>
    entry.definitions.some((definition) => definition.syntax.header.names.length > 0),
  );
  const previousFiles = [...previous.fileProjections.keys()];

  if (
    files.length === previousFiles.length &&
    files.every((file, index) => file === previousFiles[index])
  ) {
    return previous;
  }

  const entries: readonly (readonly [ZshFileHydration, FunctionTargets])[] = files.map((entry) => [
    entry,
    previous.fileProjections.get(entry) ?? projectFileFunctions(entry),
  ]);
  const targets = entries.flatMap(([, projection]) => [...projection.values()].flat());

  return {
    targets: Map.groupBy(targets, (target) => target.name),
    fileProjections: new Map(entries),
  };
}

/** 情報を付加した1ファイルから、静的な関数名と表示用の情報を持つ定義への参照を取り出す。 */
export function projectFileFunctions(entry: ZshFileHydration): FunctionTargets {
  const uri = pathToFileURL(entry.sourceFile).href;
  const targets = entry.definitions.flatMap((definition) => {
    const documentation = documentationOf(definition);
    const parameters = (documentation?.parameters ?? [])
      .map(({ parameter }) => parameter)
      .toReversed();
    const positional = parameters
      .filter((parameter) => parameter.kind === 'positional')
      .toSorted((left, right) => left.position - right.position);
    const rest = parameters.filter((parameter) => parameter.kind === 'rest');
    const named = parameters.filter((parameter) => parameter.kind === 'named');
    const args = [...positional, ...rest, ...named];
    const view = displayDocumentation(documentation);

    return definition.syntax.header.names.flatMap((word): FunctionTarget[] => {
      const name = literalWord(word);
      if (!name) {
        return [];
      }

      return [
        {
          name,
          uri,
          definition,
          nameNode: word,
          info: {
            file: entry.file,
            line: word.range.start.line + 1,
            args,
            documentation: view,
          },
        },
      ];
    });
  });

  return Map.groupBy(targets, (target) => target.name);
}

function displayDocumentation(
  documentation: FunctionDocumentation | null,
): FunctionDocumentationView {
  return {
    description:
      documentation?.description
        .map((line) => line.text)
        .join('\n')
        .trim() ?? '',
    reply: documentation?.reply?.text ?? '',
    return: documentation?.returns?.text ?? '',
    example: documentation?.examples.map((example) => example.text).join('\n\n') ?? '',
  };
}
