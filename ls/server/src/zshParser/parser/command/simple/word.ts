import { pushStack } from '../../../../util/stack';
import type { CommandNameNode, WordNode } from '../../../ast';
import type { ReadWord } from '../../readers';
import { assignmentFromWord } from '../../word/assignment';
import { readModifier } from './modifier';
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

  const modifier = readModifier({
    startState: parseState,
    isFirstModifier: collected.precommandModifiers === null,
    readWord,
  });

  if (modifier) {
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
  const assignment = assignmentFromWord(word.node);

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
      collected: { ...collected, commandName: commandNameNode(word.node) },
    };
  }
}

function commandNameNode(word: WordNode): CommandNameNode {
  return { kind: 'commandName', range: word.range, value: word.raw, word };
}
