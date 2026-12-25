import type { ResolutionContext } from '../diagnostics/resolutionContext';
import { uncertainWord } from '../diagnostics/uncertainWord';
import { decodeLiteral, literalValue } from '../embeddedSource/literal';
import type { DecodedLiteral } from '../embeddedSource/literalTypes';
import { namedKey } from '../shellSemantics/namedKey';
import { pushStack, type Stack, stackValues } from '../util/stack';
import type { FunctionParameter } from '../zshHydrator';
import type { WordNode } from '../zshParser/ast';
import { DEFAULT_CODE_LIMITS } from './limits';

export type CodeArgument =
  | {
      readonly kind: 'code';
      readonly word: WordNode;
      readonly source: DecodedLiteral;
      readonly prefix: string;
    }
  | {
      readonly kind: 'limit';
      readonly word: WordNode;
    };

type ParameterIndex = {
  readonly named: ReadonlyMap<string, FunctionParameter>;
  readonly positional: ReadonlyMap<number, FunctionParameter>;
  readonly rest: FunctionParameter | undefined;
  readonly lastPosition: number;
};

type ArgumentCursor = {
  readonly position: number;
  readonly uncertain: boolean;
};

type ArgumentProgress = {
  readonly cursor: ArgumentCursor;
  readonly arguments: Stack<CodeArgument> | null;
  readonly remaining: number;
};

type SelectedParameter = {
  readonly parameter: FunctionParameter | undefined;
  readonly prefix: number;
  readonly next: ArgumentCursor;
  readonly uncertainWord: boolean;
};

type DecodeMode = 'complete' | 'editing';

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
      uncertainWord: named.code !== null && uncertainWord(word, context),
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

function inspectCodeArgument({
  word,
  previous,
  selected,
  mode,
}: {
  readonly word: WordNode;
  readonly previous: ArgumentProgress;
  readonly selected: SelectedParameter;
  readonly mode: DecodeMode;
}): ArgumentProgress {
  const current = { ...previous, cursor: selected.next };
  const { parameter, prefix } = selected;

  if (!parameter || parameter.code === null || selected.uncertainWord) {
    return current;
  }

  if (word.raw.length > current.remaining) {
    return { ...current, arguments: pushStack({ kind: 'limit', word }, current.arguments) };
  }

  const bounded = { ...current, remaining: current.remaining - word.raw.length };
  const decoded = decodeLiteral(word, mode === 'editing');

  if (!decoded) {
    return bounded;
  }

  const source = literalValue(decoded, prefix);

  if (parameter.code.includes(source.text)) {
    return bounded;
  }

  return {
    ...bounded,
    arguments: pushStack(
      {
        kind: 'code',
        word,
        source,
        prefix: decoded.text.slice(0, prefix),
      },
      bounded.arguments,
    ),
  };
}

type CodeArgumentRequest = {
  readonly words: readonly WordNode[];
  readonly parameters: readonly FunctionParameter[];
  readonly context: ResolutionContext;
  readonly maxText?: number;
  readonly mode?: DecodeMode;
};

/** 文書でコード型を指定した引数を対応付け、引数の個数が不確かな場合は保留し、復号量を文字数の上限に計上する。 */
export function codeArguments({
  words,
  parameters,
  context,
  maxText = DEFAULT_CODE_LIMITS.text,
  mode = 'complete',
}: CodeArgumentRequest): {
  readonly arguments: readonly CodeArgument[];
  readonly inspected: number;
} {
  if (!parameters.some((parameter) => parameter.code !== null)) {
    return { arguments: [], inspected: 0 };
  }

  const indexed = indexParameters(parameters);
  const initial: ArgumentProgress = {
    cursor: { position: 0, uncertain: false },
    arguments: null,
    remaining: maxText,
  };
  const parsed = words.reduce((previous, word) => {
    const selected = selectParameter({
      word,
      cursor: previous.cursor,
      parameters: indexed,
      context,
    });

    return selected ? inspectCodeArgument({ word, previous, selected, mode }) : previous;
  }, initial);

  return {
    arguments: Array.from(stackValues(parsed.arguments)).toReversed(),
    inspected: maxText - parsed.remaining,
  };
}
