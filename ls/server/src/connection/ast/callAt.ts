import type { AstNode, SimpleCommandNode } from '../../zshParser/ast';

export function callAt(path: readonly AstNode[]): SimpleCommandNode | null {
  for (const node of path.toReversed()) {
    if (
      node.kind === 'redirect' ||
      node.kind === 'commandSubstitution' ||
      node.kind === 'processSubstitution' ||
      node.kind === 'subshellCommand'
    ) {
      return null;
    }

    if (node.kind === 'simpleCommand') {
      return node;
    }
  }

  return null;
}
