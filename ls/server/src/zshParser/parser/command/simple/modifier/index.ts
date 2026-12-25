import { again, done, loop } from '../../../../../util/loop';
import { pushStack, type Stack, stackValues } from '../../../../../util/stack';
import type {
  OptionNode,
  PrecommandModifierNode,
  PrecommandModifierType,
  WordNode,
} from '../../../../ast';
import { isProcessSubstitutionStart } from '../../../boundary/processSubstitutionStart';
import { optionFromToken } from '../../../option';
import type { ReadWord } from '../../../readers';
import { advanceState, currentToken } from '../../../state/cursor';
import { skipTrivia } from '../../../state/trivia';
import type { NodeResult, ParseState, ReadInput, ReadTransition } from '../../../state/types';

const Dash = '-';

type OptionGrammar = {
  readonly flagLetters: string;
  readonly valueOptions: ReadonlySet<string>;
};

type ModifierRule = {
  readonly kind: PrecommandModifierType;
  readonly options?: OptionGrammar;
};

/** コマンド修飾子の表記と、フラグの組み合わせや値の有無を一つに定義する。 */
const ModifierRules: ReadonlyMap<string, ModifierRule> = new Map([
  [Dash, { kind: 'dash' }],
  ['builtin', { kind: 'builtin' }],
  [
    'command',
    { kind: 'command', options: { flagLetters: 'pvV', valueOptions: new Set<string>() } },
  ],
  ['exec', { kind: 'exec', options: { flagLetters: 'cl', valueOptions: new Set(['-a']) } }],
  ['noglob', { kind: 'noglob' }],
  ['nocorrect', { kind: 'nocorrect' }],
]);

export function findModifier(value: string): ModifierRule | undefined {
  return ModifierRules.get(value);
}

export function readModifier({
  startState,
  rule,
  readWord,
}: ReadInput<{
  readonly rule: ModifierRule;
  readonly readWord: ReadWord;
}>): NodeResult<PrecommandModifierNode> {
  const modifierToken = currentToken(startState);
  const parsedOptions = readOptions({
    startState: advanceState(startState),
    grammar: rule.options,
    readWord,
  });

  return {
    node: {
      kind: 'precommandModifier',
      range: modifierRange(modifierToken.range, parsedOptions.options),
      type: rule.kind,
      options: parsedOptions.options,
    },
    nextState: parsedOptions.nextState,
  };
}

type OptionsResult = ReadTransition<{
  readonly options: readonly OptionNode[];
}>;

function readOptions({
  startState,
  grammar,
  readWord,
}: ReadInput<{
  readonly grammar: OptionGrammar | undefined;
  readonly readWord: ReadWord;
}>): OptionsResult {
  if (!grammar) {
    return { options: [], nextState: startState };
  }

  const initial: {
    readonly optionCursor: ParseState;
    readonly options: Stack<OptionNode> | null;
  } = { optionCursor: startState, options: null };

  return loop<typeof initial, OptionsResult>(initial, (progress) => {
    const candidate = skipTrivia(progress.optionCursor, 'inline');
    const option = readOption({ grammar, startState: candidate, readWord });

    return option
      ? again({ optionCursor: option.nextState, options: pushStack(option.node, progress.options) })
      : done({
          options: Array.from(stackValues(progress.options)).toReversed(),
          nextState: progress.optionCursor,
        });
  });
}

function readOption({
  grammar,
  startState,
  readWord,
}: ReadInput<{
  readonly grammar: OptionGrammar;
  readonly readWord: ReadWord;
}>): NodeResult<OptionNode> | null {
  const optionToken = currentToken(startState);

  if (optionToken.kind !== 'word') {
    return null;
  }

  if (grammar.valueOptions.has(optionToken.value)) {
    const value = readOptionValue(advanceState(startState), readWord);

    return {
      node: optionFromToken(optionToken, value.node),
      nextState: value.nextState,
    };
  }

  if (isFlagGroup(optionToken.value, grammar.flagLetters)) {
    return {
      node: optionFromToken(optionToken, null),
      nextState: advanceState(startState),
    };
  }

  return null;
}

function readOptionValue(valueStart: ParseState, readWord: ReadWord): NodeResult<WordNode | null> {
  const valueState = skipTrivia(valueStart, 'inline');
  const valueToken = currentToken(valueState);

  if (
    valueToken.kind === 'word' ||
    isProcessSubstitutionStart(valueState.source.tokens, valueState.index)
  ) {
    return readWord(valueState);
  } else {
    return { node: null, nextState: valueStart };
  }
}

function modifierRange(
  range: PrecommandModifierNode['range'],
  options: PrecommandModifierNode['options'],
): PrecommandModifierNode['range'] {
  const lastOption = options.at(-1);

  return lastOption ? { start: range.start, end: lastOption.range.end } : range;
}

function isFlagGroup(value: string, flagLetters: string): boolean {
  return (
    value.length > 1 &&
    value.startsWith(Dash) &&
    Array.from(value.slice(1)).every((letter) => flagLetters.includes(letter))
  );
}
