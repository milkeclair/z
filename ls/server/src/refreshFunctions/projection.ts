import { pathToFileURL } from 'node:url';
import { literalWord } from '../shellSemantics/literalWord';
import type {
  FunctionDocumentation,
  ParameterDoc,
  ZshFileHydration,
  ZshHydrator,
} from '../zshHydrator';
import { documentationOf } from '../zshHydrator';
import type { FunctionArgument, FunctionDocumentationView } from './functionInfo';
import { NAMED_ARG_POSITION } from './functionInfo';
import type { FunctionTarget, FunctionTargets } from './target';

export type FileFunctionProjections = ReadonlyMap<ZshFileHydration, FunctionTargets>;

/** 現在のファイル単位の変換結果を再利用し、hydratorの順序で候補を統合する。 */
export function projectFunctions(
  hydrator: ZshHydrator,
  previous: FileFunctionProjections = new Map(),
): {
  readonly targets: FunctionTargets;
  readonly fileProjections: FileFunctionProjections;
} {
  const entries: readonly (readonly [ZshFileHydration, FunctionTargets])[] = [
    ...hydrator.files.values(),
  ]
    .filter((entry) => entry.functions.length > 0)
    .map((entry) => [entry, previous.get(entry) ?? projectFileFunctions(entry)]);
  const targets = entries.flatMap(([, projection]) => [...projection.values()].flat());

  return {
    targets: Map.groupBy(targets, (target) => target.name),
    fileProjections: new Map(entries),
  };
}

/** 情報を付加した1ファイルから、静的な関数名と表示用の情報を持つ定義への参照を取り出す。 */
export function projectFileFunctions(entry: ZshFileHydration): FunctionTargets {
  const uri = pathToFileURL(entry.sourceFile).href;
  const definitions = new Set(entry.functions.map((fn) => fn.definition));
  const targets = [...definitions].flatMap((definition) => {
    const documentation = documentationOf(definition);
    const args = (documentation?.parameters ?? [])
      .toReversed()
      .map(displayArgument)
      .toSorted((left, right) => {
        if (left.isNamed && right.isNamed) {
          return 0;
        }
        if (left.isNamed) {
          return 1;
        }
        if (right.isNamed) {
          return -1;
        }
        return left.position - right.position;
      });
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
            name,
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

function displayArgument(parameter: ParameterDoc): FunctionArgument {
  const common = {
    optional: parameter.optional,
    ...(parameter.valueType ? { valueType: parameter.valueType } : {}),
    ...(parameter.literalValues ? { literalValues: parameter.literalValues } : {}),
  };

  switch (parameter.kind) {
    case 'positionalParameterDoc':
      return {
        ...common,
        position: parameter.position,
        name: parameter.description,
        isNamed: false,
      };
    case 'namedParameterDoc':
      return { ...common, position: NAMED_ARG_POSITION, name: parameter.name, isNamed: true };
    case 'restParameterDoc':
      return {
        ...common,
        position: Number.MAX_SAFE_INTEGER,
        name: parameter.parameter,
        isNamed: false,
      };
  }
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
    parameters:
      documentation?.parameters.map((parameter) => ({
        name:
          '$' +
          (parameter.kind === 'positionalParameterDoc'
            ? parameter.position
            : parameter.kind === 'namedParameterDoc'
              ? parameter.name
              : parameter.parameter),
        description: parameter.description,
      })) ?? [],
    reply: documentation?.reply?.text ?? '',
    return: documentation?.returns?.text ?? '',
    example: documentation?.examples.map((example) => example.text).join('\n\n') ?? '',
  };
}
