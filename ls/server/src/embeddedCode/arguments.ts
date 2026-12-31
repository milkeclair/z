import type { ResolutionContext } from '../diagnostics/resolutionContext';
import { type DecodeMode, decodeLiteral } from '../embeddedSource/literal';
import type { DecodedLiteral } from '../embeddedSource/literalTypes';
import { pushStack, type Stack, stackInsertionOrder } from '../util/stack';
import type { FunctionParameter } from '../zshHydrator/contracts';
import type { WordNode } from '../zshParser/ast';
import { DEFAULT_CODE_LIMITS } from './limits';
import {
  type ArgumentCursor,
  createParameterSelector,
  type SelectedParameter,
} from './parameterSelector';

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

/** 元ソースとの位置対応を保ちながら、復号済みの名前付き引数から接頭辞を取り除く。 */
function literalValue(source: DecodedLiteral, prefix: number): DecodedLiteral {
  return { ...source, text: source.text.slice(prefix), spans: source.spans.slice(prefix) };
}

type ArgumentProgress = {
  readonly cursor: ArgumentCursor;
  readonly arguments: Stack<CodeArgument> | null;
  readonly remaining: number;
};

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
  const decoded = decodeLiteral(word, mode);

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

  const selectParameter = createParameterSelector(parameters, context);
  const initial: ArgumentProgress = {
    cursor: { position: 0, uncertain: false },
    arguments: null,
    remaining: maxText,
  };
  const parsed = words.reduce((previous, word) => {
    const selected = selectParameter(word, previous.cursor);

    return selected ? inspectCodeArgument({ word, previous, selected, mode }) : previous;
  }, initial);

  return {
    arguments: stackInsertionOrder(parsed.arguments),
    inspected: maxText - parsed.remaining,
  };
}
