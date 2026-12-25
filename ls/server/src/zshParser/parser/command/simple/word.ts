import { pushStack } from '../../../../util/stack';
import type { CommandNameNode, WordNode } from '../../../ast';
import type { Token } from '../../../lexer';
import type { ReadWord } from '../../readers';
import { createAssignNodeFromWord } from './assign';
import { findModifier, readModifier } from './modifier';
import type { SimpleCommandAccumulator } from './types';

export function readCommandWord(
  accumulator: SimpleCommandAccumulator,
  token: Token,
  readWord: ReadWord,
): SimpleCommandAccumulator {
  const { collected, state } = accumulator;

  if (collected.commandName) {
    const word = readWord(state);

    return {
      ...accumulator,
      state: word.nextState,
      syntaxEndIndex: word.nextState.index,
      collected: { ...collected, arguments: pushStack(word.node, collected.arguments) },
    };
  }

  const modifierRule = findModifier(token.value);

  if (
    modifierRule &&
    (modifierRule.kind !== 'nocorrect' || collected.precommandModifiers === null)
  ) {
    const modifier = readModifier({ startState: state, rule: modifierRule, readWord });

    return {
      ...accumulator,
      state: modifier.nextState,
      syntaxEndIndex: modifier.nextState.index,
      collected: {
        ...collected,
        precommandModifiers: pushStack(modifier.node, collected.precommandModifiers),
      },
    };
  }

  const word = readWord(state);
  const assignment = createAssignNodeFromWord(word.node);

  if (assignment) {
    return {
      ...accumulator,
      state: word.nextState,
      syntaxEndIndex: word.nextState.index,
      collected: {
        ...collected,
        prefixAssignments: pushStack(assignment, collected.prefixAssignments),
      },
    };
  } else {
    return {
      ...accumulator,
      state: word.nextState,
      syntaxEndIndex: word.nextState.index,
      collected: { ...collected, commandName: createCommandNameNode(word.node) },
    };
  }
}

function createCommandNameNode(word: WordNode): CommandNameNode {
  return { kind: 'commandName', range: word.range, value: word.raw, word };
}
