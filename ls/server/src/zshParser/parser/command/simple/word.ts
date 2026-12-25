import type { CommandNameNode, WordNode } from '../../../ast';
import type { Token } from '../../../lexer';
import { readWordNode } from '../../word/composite';
import { createAssignNodeFromWord } from './assign';
import { precommandModifierType, readPrecommandModifierNode } from './modifier';
import type { SimpleCommandAccumulator } from './types';

export function readCommandWord(
  accumulator: SimpleCommandAccumulator,
  token: Token,
): SimpleCommandAccumulator {
  const modifierType = accumulator.syntax.commandName ? null : precommandModifierType(token.value);
  const word = readWordNode(accumulator.state);
  const assignment = createAssignNodeFromWord(word.node);

  if (modifierType && canReadPrecommandModifier(accumulator, modifierType)) {
    const modifier = readPrecommandModifierNode(accumulator.state, modifierType);

    return {
      ...accumulator,
      state: modifier.state,
      syntaxEndIndex: modifier.state.index,
      syntax: {
        ...accumulator.syntax,
        precommandModifiers: [...accumulator.syntax.precommandModifiers, modifier.node],
      },
    };
  } else if (!accumulator.syntax.commandName && assignment) {
    return {
      ...accumulator,
      state: word.state,
      syntaxEndIndex: word.state.index,
      syntax: {
        ...accumulator.syntax,
        prefixAssignments: [...accumulator.syntax.prefixAssignments, assignment],
      },
    };
  } else if (!accumulator.syntax.commandName) {
    return {
      ...accumulator,
      state: word.state,
      syntaxEndIndex: word.state.index,
      syntax: { ...accumulator.syntax, commandName: createCommandNameNode(word.node) },
    };
  } else {
    return {
      ...accumulator,
      state: word.state,
      syntaxEndIndex: word.state.index,
      syntax: { ...accumulator.syntax, arguments: [...accumulator.syntax.arguments, word.node] },
    };
  }
}

function canReadPrecommandModifier(
  accumulator: SimpleCommandAccumulator,
  modifierType: NonNullable<ReturnType<typeof precommandModifierType>>,
): boolean {
  return modifierType !== 'nocorrect' || accumulator.syntax.precommandModifiers.length === 0;
}

function createCommandNameNode(word: WordNode): CommandNameNode {
  return {
    kind: 'commandName',
    range: word.range,
    value: word.raw,
    word,
  };
}
