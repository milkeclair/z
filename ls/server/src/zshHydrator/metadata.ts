import type { ControlComment } from './directive';
import type { FunctionDocumentation } from './documentation';

type HydrationByKind = {
  readonly functionDocumentation: FunctionDocumentation;
  readonly controlComment: ControlComment;
};

type HydrationKind = keyof HydrationByKind;
export type Hydrated<Node, Kind extends HydrationKind> = Node & {
  readonly hydration: HydrationByKind[Kind];
};

/** ASTに付加された情報の種別を、元の構文の種別とは独立して判定する。 */
export function hasHydration<Node extends object, Kind extends HydrationKind>(
  node: Node,
  kind: Kind,
): node is Hydrated<Node, Kind> {
  return (
    'hydration' in node &&
    typeof node.hydration === 'object' &&
    node.hydration !== null &&
    'kind' in node.hydration &&
    node.hydration.kind === kind
  );
}
