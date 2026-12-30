import type { FileNode, FunctionDefinitionNode } from '../../zshParser/ast';
import { findAll } from '../../zshParser/astTraversal/findAll';
import { classInformationOf } from './classInformationOf';
import { indexCommands } from './indexes';
import type { ClassFileHydration, HydratedClassCommand } from './types';

/** 情報の付加後に役割別の索引を組み合わせ、最終ASTの参照だけを保持する。 */
export function classesFromAst(
  ast: FileNode,
  functionDefinitions?: readonly FunctionDefinitionNode[],
): ClassFileHydration {
  const commands = findAll(ast, 'simpleCommand').filter(
    (node): node is HydratedClassCommand => classInformationOf(node) !== null,
  );

  if (commands.length === 0) {
    return { definitions: [], instances: [], methodScopes: new Map() };
  }

  const functions = new Map(
    (functionDefinitions ?? findAll(ast, 'functionDefinition')).map((node) => [
      node.range.start.offset,
      node,
    ]),
  );

  return indexCommands({ ast, commands, functions });
}
