import type { DocBlockNode, FunctionDefinitionNode } from '../zshParser/ast';
import type { FunctionDocumentation } from './documentation';
import { hasHydration } from './metadata';

export function documentationOf(
  node: FunctionDefinitionNode | DocBlockNode,
): FunctionDocumentation | null {
  const block = node.kind === 'functionDefinition' ? node.leadingDoc : node;

  return block && hasHydration(block, 'functionDocumentation') ? block.hydration : null;
}
