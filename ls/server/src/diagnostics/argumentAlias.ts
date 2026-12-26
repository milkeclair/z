import { commandDispatch } from '../shellSemantics/commandDispatch';
import { namedArgumentKey } from '../shellSemantics/namedArgumentKey';
import type {
  FunctionDefinitionNode,
  ListItemNode,
  ListNode,
  SimpleCommandNode,
} from '../zshParser/ast';
import { variableArgument } from './variableArgument';

function declarationSource(
  command: SimpleCommandNode,
  name: string,
): { readonly source: string | null } | null {
  if (
    command.syntax.prefixAssignments.some((assignment) => assignment.target.name.value === name)
  ) {
    return { source: null };
  }

  if (command.semantic.role !== 'declaration') {
    return null;
  }

  const declaration = command.semantic.declaration;
  const assignment = declaration.assignments.find((entry) => entry.target.name.value === name);

  if (assignment) {
    return {
      source:
        declaration.kind === 'local' &&
        !declaration.options.some((option) => option.name.includes('g')) &&
        assignment.operator === '=' &&
        !assignment.target.subscript &&
        assignment.value
          ? variableArgument(assignment.value.value)
          : null,
    };
  }

  return declaration.names.some((entry) => entry.value === name) ? { source: null } : null;
}

type ArgumentAlias = { readonly source: string; readonly kind: 'named' | 'positional' };

export function argumentAlias({
  lists,
  definition,
  name,
  offset,
}: {
  readonly lists: readonly ListNode[];
  readonly definition: Pick<FunctionDefinitionNode, 'syntax'>;
  readonly name: string;
  readonly offset: number;
}): ArgumentAlias | null {
  for (const list of lists.toReversed()) {
    for (const item of list.items.toReversed()) {
      if (
        item.range.end.offset > offset ||
        item.range.start.offset < definition.syntax.body.range.start.offset
      ) {
        continue;
      }

      const alias = aliasFromItem(item, name);

      if (alias !== undefined) {
        return alias;
      }
    }
  }

  return null;
}

// 同名の変数が再宣言されたら、以前の引数との対応は使えない。
function aliasFromItem(
  { sublist }: Pick<ListItemNode, 'sublist'>,
  name: string,
): ArgumentAlias | null | undefined {
  if (sublist.kind !== 'sublist' || sublist.first.rest.length || sublist.first.prefix?.modifier) {
    return undefined;
  }

  const head = sublist.first.first;
  const tail = sublist.rest[0];

  if (!tail && head.kind === 'simpleCommand') {
    const value = declarationSource(head, name);

    if (!value) {
      return undefined;
    }

    return value.source ? { source: value.source, kind: 'positional' } : null;
  }

  if (
    head.kind !== 'simpleCommand' ||
    sublist.rest.length !== 1 ||
    tail.operator.type !== 'andIf' ||
    tail.pipeline.rest.length ||
    tail.pipeline.prefix?.modifier ||
    tail.pipeline.first.kind !== 'simpleCommand'
  ) {
    return undefined;
  }

  const value = declarationSource(tail.pipeline.first, name);

  if (!value) {
    return undefined;
  }

  const key = namedArgumentKey(head);

  return key &&
    commandDispatch(head.syntax.precommandModifiers).mode === 'default' &&
    value.source === 'REPLY' &&
    head.syntax.arguments[1]?.raw === '"$@"'
    ? { source: key, kind: 'named' }
    : null;
}
