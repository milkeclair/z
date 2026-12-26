import type { ResolutionContext } from '../diagnostics/resolutionContext';
import { uncertainWord } from '../diagnostics/uncertainWord';
import { namedKey } from '../shellSemantics/namedKey';
import type { FunctionParameter } from '../zshHydrator/contracts';
import type { WordNode } from '../zshParser/ast';

type ParameterIndex = {
  readonly named: ReadonlyMap<string, FunctionParameter>;
  readonly positional: ReadonlyMap<number, FunctionParameter>;
  readonly rest: FunctionParameter | undefined;
  readonly lastPosition: number;
};

export type ArgumentCursor = {
  readonly position: number;
  readonly uncertain: boolean;
};

export type SelectedParameter = {
  readonly parameter: FunctionParameter | undefined;
  readonly prefix: number;
  readonly next: ArgumentCursor;
  readonly uncertainWord: boolean;
};

function indexParameters(parameters: readonly FunctionParameter[]): ParameterIndex {
  const named = new Map(
    parameters.flatMap((parameter) =>
      parameter.kind === 'named' ? [[parameter.name, parameter]] : [],
    ),
  );
  const positional = new Map(
    parameters.flatMap((parameter) =>
      parameter.kind === 'positional' ? [[parameter.position, parameter]] : [],
    ),
  );

  return {
    named,
    positional,
    rest: parameters.find((parameter) => parameter.kind === 'rest'),
    lastPosition: [...positional.keys()].reduce(
      (maximum, position) => Math.max(maximum, position),
      0,
    ),
  };
}

function selectParameter({
  word,
  cursor,
  parameters,
  context,
}: {
  readonly word: WordNode;
  readonly cursor: ArgumentCursor;
  readonly parameters: ParameterIndex;
  readonly context: ResolutionContext;
}): SelectedParameter | null {
  const key = namedKey(word);
  const named = key ? parameters.named.get(key) : undefined;

  if (key && named) {
    return {
      parameter: named,
      prefix: key.length + 1,
      next: cursor,
      uncertainWord: named.annotation.code !== null && uncertainWord(word, context),
    };
  }

  if (cursor.uncertain) {
    return null;
  }

  const position = cursor.position + 1;
  const uncertain = uncertainWord(word, context);

  return {
    parameter:
      parameters.positional.get(position) ??
      (position > parameters.lastPosition ? parameters.rest : undefined),
    prefix: 0,
    next: { position, uncertain },
    uncertainWord: uncertain,
  };
}

export function createParameterSelector(
  parameters: readonly FunctionParameter[],
  context: ResolutionContext,
) {
  const indexed = indexParameters(parameters);

  return (word: WordNode, cursor: ArgumentCursor) =>
    selectParameter({ word, cursor, parameters: indexed, context });
}
