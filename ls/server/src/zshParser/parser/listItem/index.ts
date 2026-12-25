import type { ListItemNode } from '../../ast';
import { enclosingRange } from '../../source/enclosingRange';
import { rangeFromTokens } from '../../source/rangeFromTokens';
import type { ReadCommand } from '../readers';
import type { NodeResult, ParseState } from '../state';
import { skipTrivia, tokenSlice } from '../state';
import { parseSublist } from '../sublist';
import { readListTerminator } from './terminator';

export function parseListItem({
  state,
  readCommand,
}: {
  readonly state: ParseState;
  readonly readCommand: ReadCommand;
}): NodeResult<ListItemNode> {
  const startIndex = state.index;
  const sublist = parseSublist({
    state,
    readCommand,
  });
  const terminator = readListTerminator(skipTrivia(sublist.nextState));
  const tokens = tokenSlice(terminator.nextState, { start: startIndex });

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
