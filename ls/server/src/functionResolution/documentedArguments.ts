import { castDraft } from 'immer';
import { namedKey } from '../shellSemantics/namedKey';
import { produce } from '../util/produce';
import type { FunctionParameter } from '../zshHydrator/contracts';
import type { WordNode } from '../zshParser/ast';

export type DocumentedArgument = {
  readonly word: WordNode;
  readonly parameter: FunctionParameter;
  readonly key?: string;
  readonly uncertain: boolean;
};

/** 個数の不明な展開以降は、静的なキーで対応付けられる引数だけを返す。 */
export function documentedArguments({
  words,
  parameters,
  isUncertain,
}: {
  readonly words: readonly WordNode[];
  readonly parameters: readonly FunctionParameter[];
  readonly isUncertain: (word: WordNode) => boolean;
}): readonly DocumentedArgument[] {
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
  const rest = parameters.find((parameter) => parameter.kind === 'rest');
  const lastPosition = [...positional.keys()].reduce(
    (maximum, position) => Math.max(maximum, position),
    0,
  );
  function positionalParameter(position: number) {
    return positional.get(position) ?? (position > lastPosition ? rest : undefined);
  }

  const initial: {
    readonly nextPosition: number | null;
    readonly matches: readonly DocumentedArgument[];
  } = { nextPosition: 1, matches: [] };

  function namedParameterAt(key: string | null) {
    return key === null ? undefined : named.get(key);
  }

  return produce(initial, (draft) => {
    for (const word of words) {
      const key = namedKey(word);
      const namedParameter = namedParameterAt(key);

      if (key !== null && namedParameter) {
        const uncertain = isUncertain(word);
        draft.matches.push(castDraft({ word, parameter: namedParameter, key, uncertain }));
        continue;
      }

      const position = draft.nextPosition;

      if (position === null) {
        continue;
      }

      const uncertain = isUncertain(word);
      draft.nextPosition = uncertain ? null : position + 1;
      const parameter = positionalParameter(position);

      if (parameter) {
        draft.matches.push(castDraft({ word, parameter, uncertain }));
      }
    }
  }).matches;
}
