import { again, done, loop } from '../../../util/loop';
import { pushStack, type Stack, stackValues } from '../../../util/stack';
import type { ListItemNode, ListNode } from '../../ast';
import { rangeFromTokens } from '../../source/rangeFromTokens';
import { listTerminatorType } from '../boundary';
import { parseListItem } from '../listItem';
import type { ReadCommand } from '../readers';
import type { NodeResult, ParseState, ReadTransition } from '../state';
import { advanceState, currentToken, skipTrivia, tokenSlice } from '../state';
import type { ListEnd } from './types';

type ListItemsResult = ReadTransition<{
  readonly items: readonly ListItemNode[];
}>;

export function parseList({
  state,
  isEnd,
  readCommand,
}: {
  readonly state: ParseState;
  readonly isEnd: ListEnd;
  readonly readCommand: ReadCommand;
}): NodeResult<ListNode> {
  const startIndex = state.index;
  const result = parseListItems({
    state,
    readCommand,
    isEnd,
  });
  const tokens = tokenSlice(result.nextState, { start: startIndex });

  return {
    node: {
      kind: 'list',
      range: rangeFromTokens(tokens, {
        start: currentToken(result.nextState).range.start,
        end: currentToken(result.nextState).range.start,
      }),
      items: result.items,
    },
    nextState: result.nextState,
  };
}

function parseListItems({
  state,
  readCommand,
  isEnd,
}: {
  readonly state: ParseState;
  readonly readCommand: ReadCommand;
  readonly isEnd: ListEnd;
}): ListItemsResult {
  type Progress = {
    readonly state: ParseState;
    readonly items: Stack<ListItemNode> | null;
  };

  const result = loop<Progress, Progress>({ state: skipTrivia(state), items: null }, (progress) => {
    const { state: current, items } = progress;
    const token = currentToken(current);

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
        state: { ...current, index: current.source.tokens.length - 1 },
      });
    }

    if (listTerminatorType(token)) {
      return again({ state: skipTrivia(advanceState(current)), items });
    }

    const item = parseListItem({ state: current, readCommand });
    const next =
      item.nextState.index === current.index && !isEnd(currentToken(item.nextState))
        ? advanceState(item.nextState)
        : item.nextState;

    return again({ state: skipTrivia(next), items: pushStack(item.node, items) });
  });

  return { items: Array.from(stackValues(result.items)).toReversed(), nextState: result.state };
}
