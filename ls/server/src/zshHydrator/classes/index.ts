import { lowerBound } from '../../util/search';
import type { FileNode, FunctionDefinitionNode, SimpleCommandNode } from '../../zshParser/ast';
import { findAll } from '../../zshParser/astTraversal/findAll';
import { mapAst } from '../../zshParser/astTraversal/map';
import type { HydrationOptions } from '../directive';
import { collectClassInformation } from './collect';
import { indexCommands } from './indexes';
import type {
  ClassFileHydration,
  ClassInformation,
  ClassMethod,
  HydratedClassCommand,
} from './types';

export type {
  ClassAttribute,
  ClassDefinition,
  ClassFileHydration,
  ClassInstance,
  ClassMethod,
} from './types';

/** クラスでの役割を示す種別から、付加情報の型を絞り込む。 */
function isHydratedClassCommand(node: SimpleCommandNode): node is HydratedClassCommand {
  if (!('hydration' in node) || typeof node.hydration !== 'object' || node.hydration === null) {
    return false;
  }

  const information = node.hydration;

  return (
    'kind' in information &&
    'name' in information &&
    typeof information.name === 'string' &&
    (information.kind === 'classDefinition' ||
      information.kind === 'classAttribute' ||
      information.kind === 'classMethod' ||
      information.kind === 'classInstance')
  );
}

/** 汎用の構文ノード型を変えず、クラスの意味情報を取得する。 */
function classInformationOf(node: SimpleCommandNode): ClassInformation | null {
  return isHydratedClassCommand(node) ? node.hydration : null;
}

/** 通常の構文種別・トークン・範囲を保ったまま、クラスの意味情報を付加する。 */
function hydrateClasses(ast: FileNode, source: string, options: HydrationOptions = {}): FileNode {
  const information = collectClassInformation(ast, source, options);

  if (information.size === 0) {
    return ast;
  }

  return mapAst(ast, {
    transform: {
      simpleCommand: (node) => {
        const value = information.get(node.range.start.offset);

        if (value) {
          const hydrated: HydratedClassCommand = { ...node, hydration: value };

          return hydrated;
        }

        if (isHydratedClassCommand(node)) {
          const { hydration: _hydration, ...syntax } = node;

          return syntax;
        }

        return node;
      },
    },
  });
}

/** 情報の付加後に役割別の索引を組み合わせ、最終ASTの参照だけを保持する。 */
function classesFromAst(
  ast: FileNode,
  functionDefinitions?: readonly FunctionDefinitionNode[],
): ClassFileHydration {
  const commands = findAll(ast, 'simpleCommand').filter(isHydratedClassCommand);

  if (commands.length === 0) {
    return { definitions: [], instances: [], methodScopes: new Map() };
  }

  const functions = new Map(
    (functionDefinitions ?? findAll(ast, 'functionDefinition')).map((node) => [
      node.range.start.offset,
      node,
    ]),
  );

  return indexCommands(ast, commands, functions);
}

/** 診断時にクラスのコマンドを再解釈せず、メソッドの引数の所有関係を調べる。 */
function classMethodAt(
  classes: ClassFileHydration,
  scope: FunctionDefinitionNode | null,
  offset: number,
): ClassMethod | null {
  const methods = classes.methodScopes.get(scope) ?? [];

  const index = lowerBound(methods.length, (index) => methods[index].range.start.offset <= offset);
  const entry = methods[index - 1];

  return entry && offset < entry.range.end.offset ? entry.method : null;
}

export const ClassHydration = {
  hydrate: hydrateClasses,
  fromAst: classesFromAst,
  methodAt: classMethodAt,
  informationOf: classInformationOf,
};
