import { castDraft } from 'immer';
import { produce } from '../../util/produce';
import type { FileNode, FunctionDefinitionNode } from '../../zshParser/ast';
import { instancesFromCommands } from './instancesFromCommands';
import { type MemberGroup, membersFromCommands } from './membersFromCommands';
import type {
  ClassDefinition,
  ClassFileHydration,
  ClassMethodScope,
  HydratedClassCommand,
} from './types';

/** 定義を、最終ASTの所有関数と新しく構築したメンバーの組へ対応付ける。 */
function definitionFromCommand({
  ast,
  command,
  functions,
  members,
}: {
  readonly ast: FileNode;
  readonly command: HydratedClassCommand;
  readonly functions: ReadonlyMap<number, FunctionDefinitionNode>;
  readonly members: ReadonlyMap<number, MemberGroup>;
}): ClassDefinition | null {
  const information = command.hydration;
  const nameNode = command.syntax.arguments[0];

  if (information.kind !== 'classDefinition' || !nameNode) {
    return null;
  }

  const scope =
    information.scope.kind === 'function'
      ? (functions.get(information.scope.offset) ?? null)
      : null;
  const group = members.get(command.range.start.offset);

  return {
    kind: 'classDefinition',
    name: information.name,
    source: { declaration: command, nameNode, file: ast, range: information.range, scope },
    publication: information.publication,
    members: group ?? { attributes: [], methods: [] },
  };
}

/** 未完了と破棄済みの状態も含め、構文の順序で定義を集める。 */
function definitionsFromCommands({
  ast,
  commands,
  functions,
  members,
}: {
  readonly ast: FileNode;
  readonly commands: readonly HydratedClassCommand[];
  readonly functions: ReadonlyMap<number, FunctionDefinitionNode>;
  readonly members: ReadonlyMap<number, MemberGroup>;
}): readonly ClassDefinition[] {
  return commands
    .map((command) => definitionFromCommand({ ast, command, functions, members }))
    .filter((definition): definition is ClassDefinition => definition !== null);
}

/** 宣言を再解釈せずに引数の所有関係を判定できるよう、本体の範囲を索引化する。 */
function indexMethodScopes(
  definitions: readonly ClassDefinition[],
): ClassFileHydration['methodScopes'] {
  return produce(new Map<FunctionDefinitionNode | null, readonly ClassMethodScope[]>(), (draft) => {
    for (const definition of definitions) {
      for (const method of definition.members.methods) {
        if (method.body.kind !== 'block') {
          continue;
        }

        const key = castDraft(definition.source.scope);
        const scopes = draft.get(key) ?? [];
        scopes.push(castDraft({ method, range: method.body.range }));
        draft.set(key, scopes);
      }
    }

    for (const scopes of draft.values()) {
      scopes.sort((left, right) => left.range.start.offset - right.range.start.offset);
    }
  });
}

export function indexCommands({
  ast,
  commands,
  functions,
}: {
  readonly ast: FileNode;
  readonly commands: readonly HydratedClassCommand[];
  readonly functions: ReadonlyMap<number, FunctionDefinitionNode>;
}): ClassFileHydration {
  const members = membersFromCommands(commands);
  const definitions = definitionsFromCommands({ ast, commands, functions, members });

  return {
    definitions,
    instances: instancesFromCommands({ ast, commands, functions }),
    methodScopes: indexMethodScopes(definitions),
  };
}
