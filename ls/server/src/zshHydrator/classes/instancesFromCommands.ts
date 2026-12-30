import type { FileNode, FunctionDefinitionNode, SimpleCommandNode } from '../../zshParser/ast';
import type { ClassInstance, ClassScopeLocation, HydratedClassCommand } from './types';

/** 情報を付加した最終構文ノードだけを使い、構文スコープの所有関係を解決する。 */
function instanceScope({
  location,
  functions,
  commands,
}: {
  readonly location: ClassScopeLocation;
  readonly functions: ReadonlyMap<number, FunctionDefinitionNode>;
  readonly commands: ReadonlyMap<number, SimpleCommandNode>;
}): ClassInstance['scope'] | null {
  if (location.kind === 'file') {
    return { kind: 'file' };
  }

  if (location.kind === 'function') {
    const declaration = functions.get(location.offset);

    return declaration ? { kind: 'function', declaration } : null;
  }

  const declaration = commands.get(location.offset);

  return declaration ? { kind: 'classMethod', declaration } : null;
}

/** インスタンスのクラス名・変数名の単語を、最終ASTの所有スコープに対応付ける。 */
function instanceFromCommand({
  ast,
  command,
  functions,
  commands,
}: {
  readonly ast: FileNode;
  readonly command: HydratedClassCommand;
  readonly functions: ReadonlyMap<number, FunctionDefinitionNode>;
  readonly commands: ReadonlyMap<number, SimpleCommandNode>;
}): ClassInstance | null {
  const information = command.hydration;
  const [classNameNode, nameNode] = command.syntax.arguments;

  if (information.kind !== 'classInstance' || !classNameNode || !nameNode) {
    return null;
  }

  const scope = instanceScope({ location: information.scope, functions, commands });

  if (!scope) {
    return null;
  }

  return {
    kind: 'classInstance',
    name: information.name,
    className: information.className,
    source: { declaration: command, classNameNode, nameNode, file: ast },
    scope,
  };
}

/** コマンドや他のファイルの索引を変えず、インスタンスの束縛を集める。 */
export function instancesFromCommands({
  ast,
  commands,
  functions,
}: {
  readonly ast: FileNode;
  readonly commands: readonly HydratedClassCommand[];
  readonly functions: ReadonlyMap<number, FunctionDefinitionNode>;
}): readonly ClassInstance[] {
  const commandByOffset = new Map(commands.map((node) => [node.range.start.offset, node]));

  return commands
    .map((command) => instanceFromCommand({ ast, command, functions, commands: commandByOffset }))
    .filter((instance): instance is ClassInstance => instance !== null);
}
