import { again, done, loop } from '../../../util/loop';
import { pushStack, type Stack, stackInsertionOrder } from '../../../util/stack';
import type { RedirectNode } from '../../ast';
import type { ReadWord, RedirectOwner } from '../readers';
import { skipTrivia } from '../state/trivia';
import type { ParseState, ReadInput, ReadTransition } from '../state/types';
import { readRedirectNode } from './index';

type RedirectsReadResult = ReadTransition<{
  readonly redirects: readonly RedirectNode[];
}>;

/** 本体後のリダイレクトを、この構文が所有するときだけ連続して読む。 */
export function readTrailingRedirects({
  startState,
  readWord,
  owner,
}: ReadInput<{
  readonly readWord: ReadWord;
  readonly owner: RedirectOwner;
}>): RedirectsReadResult {
  if (owner === 'enclosing') {
    return { nextState: startState, redirects: [] };
  }

  const initial: { readonly current: ParseState; readonly redirects: Stack<RedirectNode> | null } =
    { current: startState, redirects: null };

  return loop<typeof initial, RedirectsReadResult>(initial, (progress) => {
    const candidate = skipTrivia(progress.current, 'inline');
    const result = readRedirectNode(candidate, readWord);

    if (!result) {
      return done({
        redirects: stackInsertionOrder(progress.redirects),
        nextState: progress.current,
      });
    }

    return again({
      current: result.nextState,
      redirects: pushStack(result.node, progress.redirects),
    });
  });
}
