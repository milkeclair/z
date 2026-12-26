import { castDraft } from 'immer';
import { produce } from '../../util/produce';
import type { FinishDefinitionInput, State } from './capture';
import { capturedMethod } from './capturedMethod';
import { scopeLocation } from './scopeLocation';
import { withCapture } from './withCapture';

/** クラス定義とメンバーの意味情報をまとめて確定する。 */
export function finishDefinition({
  collection,
  scope,
  capture,
  end,
  status,
}: FinishDefinitionInput): State {
  const definition = capture.definition;
  const members =
    capture.kind === 'method'
      ? [...definition.members, capturedMethod({ capture, end, isClosed: false })]
      : definition.members;
  const information = produce(collection.information, (draft) => {
    draft.set(definition.node.range.start.offset, {
      kind: 'classDefinition',
      name: definition.name,
      scope: scopeLocation(scope),
      publication: status,
      range: { start: definition.node.range.start, end: end.end },
    });

    for (const member of members) {
      draft.set(member.node.range.start.offset, member.information);
    }
  });

  const published =
    status === 'published'
      ? produce(collection.published, (draft) => {
          const key = castDraft(scope);
          const names = draft.get(key) ?? new Set<string>();
          names.add(definition.name);
          draft.set(key, names);
        })
      : collection.published;

  return { ...withCapture({ collection, scope, capture: null }), information, published };
}
