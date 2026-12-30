import { castDraft } from 'immer';
import { produce } from '../../util/produce';
import type { FunctionDefinitionNode } from '../../zshParser/ast';
import type { Capture, State } from './capture';

export function withCapture({
  collection,
  scope,
  capture,
}: {
  readonly collection: State;
  readonly scope: FunctionDefinitionNode | undefined;
  readonly capture: Capture | null;
}): State {
  const captures = produce(collection.captures, (draft) => {
    if (capture) {
      draft.set(castDraft(scope), castDraft(capture));
    } else {
      draft.delete(castDraft(scope));
    }
  });

  return { ...collection, captures };
}
