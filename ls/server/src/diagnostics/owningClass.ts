import type { CallScope } from '../functionResolution/resolveDefinition';
import { classMethodAt } from '../zshHydrator/classMethodAt';
import type { ClassDefinition, ClassFileHydration, ClassMethod } from '../zshHydrator/contracts';
import type { ZshFileHydration } from '../zshHydrator/fileHydration';
import type { AstNode, FunctionDefinitionNode, ListItemNode } from '../zshParser/ast';
import { locate } from '../zshParser/astTraversal/query';

function declaresSelf({
  item,
  start,
  offset,
}: {
  readonly item: Pick<ListItemNode, 'sublist'>;
  readonly start: number;
  readonly offset: number;
}): boolean {
  if (item.sublist.kind !== 'sublist') {
    return false;
  }

  const command = item.sublist.first.first;

  if (
    command.kind !== 'simpleCommand' ||
    command.range.start.offset < start ||
    command.range.start.offset >= offset ||
    command.semantic.role !== 'declaration'
  ) {
    return false;
  }

  const declaration = command.semantic.declaration;

  if (
    declaration.kind === 'export' ||
    declaration.options.some((option) => option.name.includes('g'))
  ) {
    return false;
  }

  return (
    declaration.names.some((name) => name.value === 'self') ||
    declaration.assignments.some((assignment) => assignment.target.name.value === 'self')
  );
}

function shadowsSelf({
  path,
  offset,
  start,
}: {
  readonly path: readonly AstNode[];
  readonly offset: number;
  readonly start: number;
}): boolean {
  return path.some(
    (node) =>
      node.kind === 'list' && node.items.some((item) => declaresSelf({ item, start, offset })),
  );
}

function methodOwnerAt({
  classes,
  scope,
  offset,
}: {
  readonly classes: ClassFileHydration;
  readonly scope: FunctionDefinitionNode | null;
  readonly offset: number;
}): {
  readonly definition: ClassDefinition;
  readonly method: ClassMethod;
} | null {
  const block = classMethodAt({ classes, scope, offset });

  for (const definition of classes.definitions) {
    if (definition.publication !== 'published' || definition.source.scope !== scope) {
      continue;
    }

    const method = definition.members.methods.find(
      (candidate) =>
        candidate === block ||
        (candidate.body.kind === 'inline' &&
          candidate.body.value.range.start.offset <= offset &&
          offset < candidate.body.value.range.end.offset),
    );

    if (method) {
      return { definition, method };
    }
  }

  return null;
}

type MethodOwner = { readonly definition: ClassDefinition; readonly method: ClassMethod };

function selfScopeAt(
  file: Pick<ZshFileHydration, 'indexes'>,
  offset: number,
): {
  readonly owner: MethodOwner | null;
  readonly blocked: boolean;
} {
  const location = locate(file.indexes.query, offset);
  const path = location?.kind === 'syntax' ? location.path : [];
  const scope =
    path
      .toReversed()
      .find((node): node is FunctionDefinitionNode => node.kind === 'functionDefinition') ?? null;

  const owner = methodOwnerAt({ classes: file.indexes.classes, scope, offset });
  const body = owner?.method.body;
  const start = body ? (body.kind === 'block' ? body.range : body.value.range).start.offset : 0;
  const shadowed = shadowsSelf({ path, offset, start });

  return {
    owner: shadowed ? null : owner,
    blocked: scope !== null || shadowed,
  };
}

/** 文字列のコードも元の所有関係から調べ、通常の関数を越えてselfの所属を推測しない。 */
export function owningClass({
  file,
  offset,
  scopes,
}: {
  readonly file: ZshFileHydration;
  readonly offset: number;
  readonly scopes: readonly CallScope[];
}): MethodOwner | null {
  const current = selfScopeAt(file, offset);

  if (current.owner || current.blocked) {
    return current.owner;
  }

  for (const scope of scopes) {
    const owner = selfScopeAt(scope.file, scope.offset);

    if (owner.owner || owner.blocked) {
      return owner.owner;
    }
  }

  return null;
}
