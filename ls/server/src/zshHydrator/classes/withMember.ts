import type { FunctionDefinitionNode } from '../../zshParser/ast';
import type { Definition, Member, State } from './capture';
import { withCapture } from './withCapture';

export function withMember({
  collection,
  scope,
  definition,
  member,
}: {
  readonly collection: State;
  readonly scope: FunctionDefinitionNode | undefined;
  readonly definition: Definition;
  readonly member: Member;
}): State {
  return withCapture({
    collection,
    scope,
    capture: {
      kind: 'definition',
      definition: {
        ...definition,
        members: [...definition.members, member],
      },
    },
  });
}
