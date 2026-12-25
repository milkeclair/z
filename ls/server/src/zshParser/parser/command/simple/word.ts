import { pushStack } from '../../../../util/stack';
import type { CommandNameNode, WordNode } from '../../../ast';
import type { Token } from '../../../lexer';
import type { ReadWord } from '../../context';
import { createAssignNodeFromWord } from './assign';
import { precommandModifierType, readPrecommandModifierNode } from './modifier';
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
      state: word.state,
      syntaxEndIndex: word.state.index,
      collected: { ...collected, arguments: pushStack(word.node, collected.arguments) },
    };
  }

  const modifierType = precommandModifierType(token.value);

  if (modifierType && (modifierType !== 'nocorrect' || collected.precommandModifiers === null)) {
    const modifier = readPrecommandModifierNode(state, modifierType, readWord);

    return {
      ...accumulator,
      state: modifier.state,
      syntaxEndIndex: modifier.state.index,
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
      state: word.state,
      syntaxEndIndex: word.state.index,
      collected: {
        ...collected,
        prefixAssignments: pushStack(assignment, collected.prefixAssignments),
      },
    };
  } else {
    return {
      ...accumulator,
      state: word.state,
      syntaxEndIndex: word.state.index,
      collected: { ...collected, commandName: createCommandNameNode(word.node) },
    };
  }
}

function createCommandNameNode(word: WordNode): CommandNameNode {
  return { kind: 'commandName', range: word.range, value: word.raw, word };
}
