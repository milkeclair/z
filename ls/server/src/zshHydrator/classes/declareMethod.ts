import type { Capture, ClassDirective, State } from './capture';
import { finishDefinition } from './finishDefinition';
import { isClassIdentifier } from './isClassIdentifier';
import { methodArguments } from './methodArguments';
import { withCapture } from './withCapture';
import { withMember } from './withMember';

/** 本体の収集を開始するか、引数で指定した本体の元の単語範囲を保持する。 */
export function declareMethod({
  directive,
  capture,
  collection,
}: {
  readonly directive: ClassDirective;
  readonly capture: Extract<Capture, { kind: 'definition' }>;
  readonly collection: State;
}): State {
  const [name] = directive.args;
  const method = methodArguments(directive.command);

  if (!isClassIdentifier(name) || !method) {
    return collection;
  }

  const definition = capture.definition;
  const access = collection.receiverAccess(directive.command, definition.name);
  const duplicate = definition.members.some(
    (member) => member.information.kind === 'classMethod' && member.information.name === name,
  );

  if (duplicate) {
    return !method.body
      ? finishDefinition({
          collection,
          scope: directive.scope,
          capture,
          end: directive.command.range,
          status: 'aborted',
        })
      : collection;
  }

  if (!method.body) {
    return withCapture({
      collection,
      scope: directive.scope,
      capture: {
        kind: 'method',
        definition,
        node: directive.command,
        name,
        depth: directive.position.depth,
        access,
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
        kind: 'classMethod',
        name,
        access,
        classOffset: definition.node.range.start.offset,
        body: { kind: 'inline', range: method.body.range },
      },
    },
  });
}
