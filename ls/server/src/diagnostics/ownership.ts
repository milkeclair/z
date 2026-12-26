import { literalWord } from '../shellSemantics/literalWord';
import { namedKey } from '../shellSemantics/namedKey';
import { standalonePipeline } from '../shellSemantics/standalonePipeline';
import type { ClassInstance } from '../zshHydrator/classes';
import { ClassHydration } from '../zshHydrator/classes';
import { documentationOf } from '../zshHydrator/documentationOf';
import type { ZshFileHydration } from '../zshHydrator/fileHydration';
import type {
  FunctionDefinitionNode,
  ListItemNode,
  ListNode,
  PipelineNode,
  SimpleCommandNode,
  WordNode,
} from '../zshParser/ast';
import { locate } from '../zshParser/astTraversal/query';
import { ClassContracts } from './classContracts';

export type ClassReferenceIssue = {
  readonly code:
    | 'class-reference-moved'
    | 'class-readonly-write'
    | 'class-argument-type'
    | 'class-owner-required'
    | 'class-reference-uninitialized';
  readonly message: string;
};

type OwnerBinding = {
  readonly instance: ClassInstance | null;
  readonly className: string;
  readonly state: 'owner' | 'moved' | 'maybe-moved' | 'maybe-uninitialized';
};

type Move = {
  readonly from: string;
  readonly to: string | null;
  readonly instance: ClassInstance | null;
  readonly className: string;
  readonly offset: number;
  readonly list: ListNode;
  readonly scope: Scope;
  readonly conditional: { readonly list: ListNode; readonly offset: number } | null;
};

type Scope = FunctionDefinitionNode | SimpleCommandNode | null;
type Site = {
  readonly lists: readonly ListNode[];
  readonly scope: Scope;
};

export type Ownership = {
  readonly moves: readonly Move[];
  readonly typedFunctions: boolean;
};

function siteAt(file: ZshFileHydration, offset: number): Site | null {
  const location = locate(file.indexes.query, offset);

  if (location?.kind !== 'syntax') {
    return null;
  }

  const scope = location.path.findLast((node) => node.kind === 'functionDefinition') ?? null;
  const method = ClassHydration.methodAt(file.indexes.classes, scope, offset);

  return {
    lists: location.path.filter((node) => node.kind === 'list'),
    scope: method?.declaration ?? scope,
  };
}

function standalone(item: ListItemNode): SimpleCommandNode | null {
  const command = standalonePipeline(item)?.first;

  return command?.kind === 'simpleCommand' ? command : null;
}

function simplePipelineCommand(pipeline: PipelineNode): SimpleCommandNode | null {
  const { first, prefix, rest } = pipeline;

  return !prefix?.modifier && rest.length === 0 && first.kind === 'simpleCommand' ? first : null;
}

function moveCommand(item: ListItemNode): SimpleCommandNode | null {
  const direct = standalone(item);

  if (direct) {
    return direct;
  }

  const { sublist, terminator } = item;

  if (
    sublist.kind !== 'sublist' ||
    sublist.rest.length !== 1 ||
    (terminator && terminator.type !== 'newline' && terminator.type !== 'semicolon')
  ) {
    return null;
  }

  const move = simplePipelineCommand(sublist.first);
  const guard = sublist.rest[0];

  if (!move || guard.operator.type !== 'orIf') {
    return null;
  }

  const failureCommand = simplePipelineCommand(guard.pipeline);
  const failure = failureCommand && ClassContracts.commandName(failureCommand);

  return failure === 'return' || failure === 'exit' ? move : null;
}

function before(lists: readonly ListNode[], offset: number): readonly SimpleCommandNode[] {
  return lists.flatMap((list) =>
    list.items.flatMap((item) => {
      const command = standalone(item);

      return command && command.range.end.offset <= offset ? [command] : [];
    }),
  );
}

function variable(arg: string | null, name: string): string | null {
  if (!arg?.startsWith(name + '=')) {
    return null;
  }

  return ClassContracts.variableName(arg.slice(name.length + 1));
}

function syntacticScope(instance: ClassInstance): Scope {
  return instance.scope.kind === 'file' ? null : instance.scope.declaration;
}

function visibleInstances(
  file: ZshFileHydration,
  site: Site,
  offset: number,
  binding: string,
): readonly ClassInstance[] {
  return file.indexes.classes.instances.filter((instance) => {
    if (
      instance.name !== binding ||
      syntacticScope(instance) !== site.scope ||
      instance.declaration.range.end.offset > offset
    ) {
      return false;
    }

    const list = siteAt(file, instance.declaration.range.start.offset)?.lists.at(-1);

    return list !== undefined && site.lists.includes(list);
  });
}

/** 同じ構文スコープから見える束縛と、先行する移動をソース順で直前の参照に対応付ける。 */
function ownerAt(
  file: ZshFileHydration,
  binding: string,
  offset: number,
  moves: readonly Move[],
): OwnerBinding | null {
  const site = hasBinding(file, binding, moves) ? siteAt(file, offset) : null;

  if (!site) {
    return null;
  }

  for (const event of moves.toReversed()) {
    if (!appliesToBinding(event, site, binding, offset)) {
      continue;
    }

    if (site.lists.includes(event.list)) {
      return {
        instance: event.instance,
        className: event.className,
        state: event.from === binding ? 'moved' : 'owner',
      };
    }

    if (isAfterBranch(event.conditional, site, offset)) {
      return {
        instance: event.instance,
        className: event.className,
        state: event.from === binding ? 'maybe-moved' : 'maybe-uninitialized',
      };
    }
  }

  return uniqueOwner(visibleInstances(file, site, offset, binding));
}

function isAfterBranch(branch: Move['conditional'], site: Site, offset: number) {
  return branch && branch.offset <= offset && site.lists.includes(branch.list);
}

function uniqueOwner(candidates: readonly ClassInstance[]): OwnerBinding | null {
  const [instance] = candidates;

  return candidates.length === 1
    ? { instance, className: instance.className, state: 'owner' }
    : null;
}

function hasBinding(file: ZshFileHydration, binding: string, moves: readonly Move[]) {
  return (
    file.indexes.classes.instances.some((instance) => instance.name === binding) ||
    moves.some((move) => move.to === binding || move.from === binding)
  );
}

function appliesToBinding(event: Move, site: Site, binding: string, offset: number) {
  return (
    event.offset <= offset &&
    event.scope === site.scope &&
    (event.from === binding || event.to === binding)
  );
}

function declares(command: SimpleCommandNode, name: string): boolean {
  if (command.semantic.role !== 'declaration') {
    return false;
  }

  const declaration = command.semantic.declaration;

  return (
    declaration.names.some((node) => node.value === name) ||
    declaration.assignments.some((assignment) => assignment.target.name.value === name)
  );
}

function isWritableDestination(command: SimpleCommandNode, name: string): boolean {
  if (command.semantic.role !== 'declaration') {
    return false;
  }

  const { kind, options, names, assignments } = command.semantic.declaration;

  if (kind !== 'local' && kind !== 'typeset') {
    return false;
  }

  if (options.length) {
    return false;
  }

  if (names.some((declared) => declared.value === name)) {
    return true;
  }

  return assignments.some(
    (assignment) =>
      assignment.target.name.value === name &&
      assignment.operator === '=' &&
      !assignment.target.subscript &&
      assignment.value !== null &&
      literalWord(assignment.value.value) === '',
  );
}

function exitsAfter(item: ListItemNode, offset: number) {
  if (item.range.start.offset <= offset) {
    return false;
  }

  const command = standalone(item);
  const name = command && ClassContracts.commandName(command);

  return name === 'return' || name === 'exit';
}

function afterConditional(file: ZshFileHydration, offset: number): Move['conditional'] {
  const location = locate(file.indexes.query, offset);

  if (location?.kind !== 'syntax') {
    return null;
  }

  const path = location.path;
  const branch = path.findLastIndex((node) => node.kind === 'ifCommand');

  if (
    branch < 0 ||
    path
      .slice(branch + 1)
      .some(
        (node) =>
          node.kind === 'subshellCommand' ||
          node.kind === 'functionDefinition' ||
          node.kind === 'commandSubstitution' ||
          node.kind === 'processSubstitution',
      )
  ) {
    return null;
  }

  const arm = path.slice(branch + 1).find((node) => node.kind === 'ifBranch');
  const condition = arm?.condition.items.length === 1 ? standalone(arm.condition.items[0]) : null;

  if (
    condition &&
    ClassContracts.commandName(condition) === 'false' &&
    !condition.syntax.arguments.length
  ) {
    return null;
  }

  const branchLists = path.slice(branch + 1).filter((node) => node.kind === 'list');

  if (branchLists.some((list) => list.items.some((item) => exitsAfter(item, offset)))) {
    return null;
  }

  const parent = path.slice(0, branch).findLast((node) => node.kind === 'list');
  const command = path[branch];

  return parent ? { list: parent, offset: command.range.end.offset } : null;
}

/** 明示された移動と、関数の所有権引数で消費される変数を記録する。 */
function classOwnership(
  file: ZshFileHydration,
  commands: readonly SimpleCommandNode[],
  resolve: (name: string, offset: number) => FunctionDefinitionNode | null,
  isUncertain: (word: WordNode) => boolean,
): Ownership {
  const moves: Move[] = [];
  const typedFunctions = file.indexes.definitions.some((definition) =>
    documentationOf(definition)?.parameters.some(
      ({ parameter }) => parameter.annotation.classReference,
    ),
  );

  if (!file.indexes.classes.instances.length && !typedFunctions) {
    return { moves, typedFunctions };
  }

  for (const command of commands) {
    const name = ClassContracts.commandName(command);

    if (!name) {
      continue;
    }

    const offset = command.range.start.offset;

    if (name === 'z.cls.owner.move') {
      const move = explicitMove(file, command, { moves, typedFunctions });

      if (move) {
        moves.push(move);
      }

      continue;
    }

    const target = resolve(name, offset);

    if (target) {
      recordConsumedArguments({ file, command, moves }, target, isUncertain);
    }
  }

  return { moves, typedFunctions };
}

function explicitMove(
  file: ZshFileHydration,
  command: SimpleCommandNode,
  { moves, typedFunctions }: Ownership,
): Move | null {
  const offset = command.range.start.offset;
  const transfer = moveArguments(command);

  if (!transfer) {
    return null;
  }

  return moveBetweenBindings({ file, command, offset }, transfer, { moves, typedFunctions });
}

function moveArguments(command: SimpleCommandNode) {
  const args = command.syntax.arguments.map((word) => literalWord(word));
  const direct = args.map((arg) => variable(arg, 'from')).find((value) => value !== null);
  const source = command.syntax.arguments.find((argument) => namedKey(argument) === 'from');
  const from = direct ?? (source && ClassContracts.variableArgument(source, 'from'));
  const to = args.map((arg) => variable(arg, 'to')).find((value) => value !== null);

  if (!from || !to || from === to || args.length !== 2) {
    return null;
  }

  return { from, to, direct };
}

function moveBetweenBindings(
  {
    file,
    command,
    offset,
  }: {
    readonly file: ZshFileHydration;
    readonly command: SimpleCommandNode;
    readonly offset: number;
  },
  { from, to, direct }: NonNullable<ReturnType<typeof moveArguments>>,
  { moves, typedFunctions }: Ownership,
): Move | null {
  const site = siteAt(file, offset);
  const list = site?.lists.at(-1);

  if (!site || !list) {
    return null;
  }

  const item = list.items.find((entry) => moveCommand(entry) === command);
  const destination = before(site.lists, offset).findLast((entry) => declares(entry, to));

  if (!item || !destination || !isWritableDestination(destination, to)) {
    return null;
  }

  const binding = ownerAt(file, from, offset, moves);
  const formal =
    !direct && typedFunctions
      ? ClassContracts.parameterAt(file, from, offset)?.annotation.classReference
      : undefined;
  const formalClass = formal?.access === 'owner' ? formal.className : null;
  const className = binding?.state === 'owner' ? binding.className : formalClass;

  if (!className || ownerAt(file, to, offset, moves)) {
    return null;
  }

  return {
    from,
    to,
    offset: item.range.end.offset,
    scope: site.scope,
    list,
    instance: binding?.instance ?? null,
    className,
    conditional: afterConditional(file, offset),
  };
}

function recordConsumedArguments(
  {
    file,
    command,
    moves,
  }: {
    readonly file: ZshFileHydration;
    readonly command: SimpleCommandNode;
    readonly moves: Move[];
  },
  target: FunctionDefinitionNode,
  isUncertain: (word: WordNode) => boolean,
) {
  const offset = command.range.start.offset;

  const consumed = ClassContracts.arguments(command, target, isUncertain).flatMap(
    ({ type, ownerName }) =>
      type.access === 'owner' && ownerName ? [{ className: type.className, from: ownerName }] : [],
  );

  if (!consumed.length) {
    return;
  }

  const site = siteAt(file, offset);
  const list = site?.lists.at(-1);
  const item = list?.items.find((entry) => moveCommand(entry) === command);

  if (!site || !list || !item) {
    return;
  }

  for (const { className, from } of consumed) {
    const binding = ownerAt(file, from, offset, moves);

    if (binding?.state !== 'owner' || binding.className !== className) {
      continue;
    }

    moves.push({
      from,
      to: null,
      offset: item.range.end.offset,
      scope: site.scope,
      list,
      instance: binding.instance,
      className: binding.className,
      conditional: afterConditional(file, offset),
    });
  }
}

/** 所有権を必要とする操作を、静的に特定できる変数名から検証する。 */
function ownershipOperationIssue(
  file: ZshFileHydration,
  command: SimpleCommandNode,
  ownership: Ownership,
): ClassReferenceIssue | null {
  const name = ClassContracts.commandName(command);

  if (name !== 'z.cls.owner.move' && name !== 'z.cls.delete') {
    return null;
  }

  const key = name === 'z.cls.owner.move' ? 'from' : undefined;
  const argument = key
    ? command.syntax.arguments.find((word) => namedKey(word) === key)
    : command.syntax.arguments[0];

  if (!argument) {
    return null;
  }

  const literal = literalWord(argument);
  const explicitName = key ? variable(literal, key) : literal;
  const binding = explicitName ?? ClassContracts.variableArgument(argument, key);

  if (!binding) {
    return null;
  }

  const offset = command.range.start.offset;
  const reference = ownership.typedFunctions
    ? ClassContracts.parameterAt(file, binding, offset)?.annotation.classReference
    : undefined;

  if (reference && reference.access !== 'owner') {
    return {
      code: 'class-owner-required',
      message: name + ' requires ownership of ' + binding + '.',
    };
  }

  const state = ownerAt(file, binding, offset, ownership.moves)?.state;

  if (state === 'moved' || state === 'maybe-moved') {
    return {
      code: 'class-reference-moved',
      message:
        name +
        ' uses the reference ' +
        binding +
        (state === 'moved' ? ' whose ownership was moved.' : ' whose ownership may have moved.'),
    };
  }

  return null;
}

export const Ownership = {
  ownerAt,
  analyze: classOwnership,
  operationIssue: ownershipOperationIssue,
};
