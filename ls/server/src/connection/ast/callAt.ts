import type { AstNode, SimpleCommandNode } from '../../zshParser/ast';

export function callAt(path: readonly AstNode[]): SimpleCommandNode | null {
  const nearest = path.findLast(
    (node) =>
      node.kind === 'simpleCommand' ||
      node.kind === 'redirect' ||
      node.kind === 'commandSubstitution' ||
      node.kind === 'processSubstitution' ||
      node.kind === 'subshellCommand',
  );

  return nearest?.kind === 'simpleCommand' ? nearest : null;
}
