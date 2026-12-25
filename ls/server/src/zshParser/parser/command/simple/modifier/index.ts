import { appendItems, collectArray, numberRange } from '../../../../../util/collections';
import { again, done, loop } from '../../../../../util/loop';
import type { OptionNode, PrecommandModifierNode, PrecommandModifierType } from '../../../../ast';
import type { Token } from '../../../../lexer';
import type { ReadWord } from '../../../readers';
import { createOptionNodeFromToken } from '../../../option';
import type { NodeResult, ParseState } from '../../../state';
import { advanceState, currentToken, skipInlineTrivia } from '../../../state';
import { isProcessSubstitutionStart } from '../../../word';

const Dash = '-';

export function precommandModifierType(value: string): PrecommandModifierType | null {
  if (value === Dash) {
    return 'dash';
  } else if (
    value === 'builtin' ||
    value === 'command' ||
    value === 'exec' ||
    value === 'noglob' ||
    value === 'nocorrect'
  ) {
    return value;
  } else {
    return null;
  }
}

export function readPrecommandModifierNode(
  state: ParseState,
  type: PrecommandModifierType,
  readWord: ReadWord,
): NodeResult<PrecommandModifierNode> {
  const token = currentToken(state);
  const result = readPrecommandOptions({
    state: advanceState(state),
    type,
    readWord,
  });

  return {
    node: {
      kind: 'precommandModifier',
      range: precommandModifierRange(token.range, result.options),
      type,
      options: result.options,
    },
    state: result.state,
  };
}

type OptionsResult = {
  readonly options: readonly OptionNode[];
  readonly state: ParseState;
};

function readPrecommandOptions({
  state,
  type,
  readWord,
}: {
  readonly state: ParseState;
  readonly type: PrecommandModifierType;
  readonly readWord: ReadWord;
}): OptionsResult {
  const initial = { current: state, options: collectArray<OptionNode>() };

  return loop<typeof initial, OptionsResult>(initial, (progress) => {
    const candidate = skipInlineTrivia(progress.current);
    const option = createPrecommandOption(type, currentToken(candidate), candidate, readWord);

    return option
      ? again({ current: option.state, options: appendItems(progress.options, option.node) })
      : done({ options: progress.options, state: progress.current });
  });
}

function createPrecommandOption(
  type: PrecommandModifierType,
  token: Token,
  state: ParseState,
  readWord: ReadWord,
): NodeResult<OptionNode> | null {
  if (token.kind !== 'word') {
    return null;
  } else if (type === 'command' && isCommandOption(token.value)) {
    return {
      node: createOptionNodeFromToken(token, null),
      state: advanceState(state),
    };
  } else if (type === 'exec' && isExecValueOption(token.value)) {
    return createExecValueOption(token, state, readWord);
  } else if (type === 'exec' && isExecFlagOption(token.value)) {
    return {
      node: createOptionNodeFromToken(token, null),
      state: advanceState(state),
    };
  } else {
    return null;
  }
}

function createExecValueOption(
  token: Token,
  state: ParseState,
  readWord: ReadWord,
): NodeResult<OptionNode> {
  const valueState = skipInlineTrivia(advanceState(state));
  const valueToken = currentToken(valueState);

  if (
    valueToken.kind === 'word' ||
    isProcessSubstitutionStart(valueState.source.tokens, valueState.index)
  ) {
    const value = readWord(valueState);

    return {
      node: createOptionNodeFromToken(token, value.node),
      state: value.state,
    };
  } else {
    return {
      node: createOptionNodeFromToken(token, null),
      state: advanceState(state),
    };
  }
}

function precommandModifierRange(
  range: PrecommandModifierNode['range'],
  options: PrecommandModifierNode['options'],
): PrecommandModifierNode['range'] {
  const lastOption = options[options.length - 1];

  if (lastOption) {
    return {
      start: range.start,
      end: lastOption.range.end,
    };
  } else {
    return range;
  }
}

function isCommandOption(value: string): boolean {
  return value.length > 1 && value[0] === Dash && containsOnlyCommandOptionChars(value, 1);
}

function isExecValueOption(value: string): boolean {
  return value === '-a';
}

function isExecFlagOption(value: string): boolean {
  return value.length > 1 && value[0] === Dash && containsOnlyExecFlagOptionChars(value, 1);
}

function containsOnlyCommandOptionChars(value: string, index: number): boolean {
  return numberRange(index, value.length).every((cursor) => 'pvV'.includes(value[cursor]));
}

function containsOnlyExecFlagOptionChars(value: string, index: number): boolean {
  return numberRange(index, value.length).every((cursor) => 'cl'.includes(value[cursor]));
}
