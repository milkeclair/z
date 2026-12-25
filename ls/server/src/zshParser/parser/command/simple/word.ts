import { pushStack } from '../../../../util/stack';
import type { CommandNameNode, WordNode } from '../../../ast';
import type { ReadWord } from '../../readers';
import { currentToken } from '../../state/cursor';
import { createAssignNodeFromWord } from './assign';
import { findModifier, readModifier } from './modifier';
import type { SimpleCommandAccumulator } from './types';

export function readCommandWord(
  accumulator: SimpleCommandAccumulator,
  readWord: ReadWord,
): SimpleCommandAccumulator {
  const { collected, parseState } = accumulator;

  if (collected.commandName) {
    const word = readWord(parseState);

    return {
      ...accumulator,
      parseState: word.nextState,
      syntaxEndIndex: word.nextState.index,
      collected: { ...collected, arguments: pushStack(word.node, collected.arguments) },
    };
  }

  const modifierRule = findModifier(currentToken(parseState).value);

  if (
    modifierRule &&
    (modifierRule.kind !== 'nocorrect' || collected.precommandModifiers === null)
  ) {
    const modifier = readModifier({ startState: parseState, rule: modifierRule, readWord });

    return {
      ...accumulator,
      parseState: modifier.nextState,
      syntaxEndIndex: modifier.nextState.index,
      collected: {
        ...collected,
        precommandModifiers: pushStack(modifier.node, collected.precommandModifiers),
      },
    };
  }

  const word = readWord(parseState);
  const assignment = createAssignNodeFromWord(word.node);

  if (assignment) {
    return {
      ...accumulator,
      parseState: word.nextState,
      syntaxEndIndex: word.nextState.index,
      collected: {
        ...collected,
        prefixAssignments: pushStack(assignment, collected.prefixAssignments),
      },
    };
  } else {
    return {
      ...accumulator,
      parseState: word.nextState,
      syntaxEndIndex: word.nextState.index,
      collected: { ...collected, commandName: createCommandNameNode(word.node) },
    };
  }
}

function createCommandNameNode(word: WordNode): CommandNameNode {
  return { kind: 'commandName', range: word.range, value: word.raw, word };
}
