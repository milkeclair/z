import { again, done, loop } from '../../../util/loop';
import { pushStack, type Stack, stackInsertionOrder } from '../../../util/stack';
import type { ListItemNode, ListNode } from '../../ast';
import { rangeFromTokens } from '../../source/rangeFromTokens';
import { listTerminatorType } from '../boundary/listTerminator';
import { parseListItem } from '../listItem';
import type { ReadCommand } from '../readers';
import { tokenCursor } from '../state/cursor';
import { skipTrivia } from '../state/trivia';
import type { NodeResult, ParseState, ReadInput, ReadTransition } from '../state/types';
import type { ListEnd } from './types';

type ListItemsResult = ReadTransition<{
  readonly items: readonly ListItemNode[];
}>;

export function parseList({
  startState,
  isEnd,
  readCommand,
}: ReadInput<{
  readonly isEnd: ListEnd;
  readonly readCommand: ReadCommand;
}>): NodeResult<ListNode> {
  const startIndex = startState.index;
  const result = parseListItems({
    startState,
    readCommand,
    isEnd,
  });
  const end = tokenCursor(result.nextState);
  const tokens = end.consumed({ start: startIndex });

  return {
    node: {
      kind: 'list',
      range: rangeFromTokens(tokens, {
        start: end.token.range.start,
        end: end.token.range.start,
      }),
      items: result.items,
    },
    nextState: result.nextState,
  };
}

function parseListItems({
  startState,
  readCommand,
  isEnd,
}: ReadInput<{
  readonly readCommand: ReadCommand;
  readonly isEnd: ListEnd;
}>): ListItemsResult {
  type Progress = {
    readonly parseState: ParseState;
    readonly items: Stack<ListItemNode> | null;
  };

  const result = loop<Progress, Progress>(
    { parseState: skipTrivia(startState), items: null },
    (progress) => {
      const { parseState: current, items } = progress;
      const position = tokenCursor(current);
      const token = position.token;

      if (isEnd(token)) {
        return done(progress);
      }

      if (current.stopped) {
        const range = { start: token.range.start, end: current.source.eof.range.end };
        const item: ListItemNode = {
          kind: 'listItem',
          range,
          terminator: null,
          sublist: { kind: 'unknown', range, reason: 'nestingLimitExceeded' },
        };

        return done({
          items: pushStack(item, items),
          parseState: { ...current, index: current.source.tokens.length - 1 },
        });
      }

      if (listTerminatorType(token)) {
        return again({ parseState: skipTrivia(position.advance()), items });
      }

      const item = parseListItem({ startState: current, readCommand });
      const next =
        item.nextState.index === current.index && !isEnd(tokenCursor(item.nextState).token)
          ? tokenCursor(item.nextState).advance()
          : item.nextState;

      return again({ parseState: skipTrivia(next), items: pushStack(item.node, items) });
    },
  );

  return {
    items: stackInsertionOrder(result.items),
    nextState: result.parseState,
  };
}
