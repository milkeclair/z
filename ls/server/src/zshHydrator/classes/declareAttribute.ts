import { literalWord } from '../../shellSemantics/literalWord';
import { attributeArguments } from './attribute';
import type { ClassDirective, Definition, State } from './capture';
import { isClassIdentifier } from './isClassIdentifier';
import { withCapture } from './withCapture';
import { withMember } from './withMember';

function isAttributeName(value: string | null): value is string {
  return isClassIdentifier(value) && value !== 'REPLY' && value !== 'reply';
}

/** クラス内で最初に現れた有効な属性宣言を保持する。 */
export function declareAttribute({
  directive,
  definition,
  collection,
}: {
  readonly directive: Pick<ClassDirective, 'command' | 'scope'>;
  readonly definition: Definition;
  readonly collection: State;
}): State {
  const attribute = attributeArguments(directive.command);
  const name = attribute && literalWord(attribute.nameNode);
  const duplicate = definition.members.some(
    ({ information }) => information.kind === 'classAttribute' && information.name === name,
  );

  if (!isAttributeName(name) || duplicate) {
    return withCapture({
      collection,
      scope: directive.scope,
      capture: {
        kind: 'definition',
        definition: { ...definition, failed: true },
      },
    });
  }

  return withMember({
    collection,
    scope: directive.scope,
    definition,
    member: {
      node: directive.command,
      information: {
        kind: 'classAttribute',
        name,
        classOffset: definition.node.range.start.offset,
      },
    },
  });
}
