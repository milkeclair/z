import type { ListItemNode } from '../../ast';
import { enclosingRange } from '../../source/enclosingRange';
import { rangeFromTokens } from '../../source/rangeFromTokens';
import type { ReadCommand } from '../readers';
import { tokenCursor } from '../state/cursor';
import { skipTrivia } from '../state/trivia';
import type { NodeResult, ReadInput } from '../state/types';
import { parseSublist } from '../sublist';
import { readListTerminator } from './terminator';

export function parseListItem({
  startState,
  readCommand,
}: ReadInput<{
  readonly readCommand: ReadCommand;
}>): NodeResult<ListItemNode> {
  const startIndex = startState.index;
  const sublist = parseSublist({
    startState,
    readCommand,
  });
  const terminator = readListTerminator(skipTrivia(sublist.nextState));
  const tokens = tokenCursor(terminator.nextState).consumed({ start: startIndex });

  return {
    node: {
      kind: 'listItem',
      range: enclosingRange(rangeFromTokens(tokens, sublist.node.range), [sublist.node]),
      sublist: sublist.node,
      terminator: terminator.node,
    },
    nextState: terminator.nextState,
  };
}
