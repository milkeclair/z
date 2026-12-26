import type { Capture, ClassDirective, State } from './capture';
import { isClassIdentifier } from './isClassIdentifier';
import { scopeLocation } from './scopeLocation';
import type { ClassScopeLocation } from './types';

/** 通常の関数または収集中のメソッドのスコープに、インスタンスの束縛を記録する。 */
export function declareInstance({
  directive,
  capture,
  collection,
}: {
  readonly directive: Pick<ClassDirective, 'command' | 'args' | 'scope'>;
  readonly capture: Capture | undefined;
  readonly collection: State;
}): State {
  const [className, name] = directive.args;

  if (directive.args.length !== 2 || !isClassIdentifier(className) || !isClassIdentifier(name)) {
    return collection;
  }

  const scope: ClassScopeLocation =
    capture?.kind === 'method'
      ? { kind: 'classMethod', offset: capture.node.range.start.offset }
      : scopeLocation(directive.scope);

  return {
    ...collection,
    information: collection.information.set(directive.command.range.start.offset, {
      kind: 'classInstance',
      name,
      className,
      scope,
    }),
  };
}
