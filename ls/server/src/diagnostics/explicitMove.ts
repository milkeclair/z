import { literalWord } from '../shellSemantics/literalWord';
import { namedKey } from '../shellSemantics/namedKey';
import type { ZshFileHydration } from '../zshHydrator/fileHydration';
import type { ListNode, SimpleCommandNode } from '../zshParser/ast';
import { afterConditional } from './afterConditional';
import { moveCommand } from './moveCommand';
import type { Move, Ownership } from './moveTypes';
import { ownerAt } from './ownerAt';
import { ownerVariable } from './ownerVariable';
import { parameterAt } from './parameterAt';
import { siteAt } from './siteAt';
import { standaloneCommand } from './standaloneCommand';
import { variableArgument } from './variableArgument';

function before(lists: readonly ListNode[], offset: number): readonly SimpleCommandNode[] {
  return lists.flatMap((list) =>
    list.items.flatMap((item) => {
      const command = standaloneCommand(item);

      return command && command.range.end.offset <= offset ? [command] : [];
    }),
  );
}

function declares(command: Pick<SimpleCommandNode, 'semantic'>, name: string): boolean {
  if (command.semantic.role !== 'declaration') {
    return false;
  }

  const declaration = command.semantic.declaration;

  return (
    declaration.names.some((node) => node.value === name) ||
    declaration.assignments.some((assignment) => assignment.target.name.value === name)
  );
}

function isWritableDestination(
  command: Pick<SimpleCommandNode, 'semantic'>,
  name: string,
): boolean {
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

export function explicitMove({
  file,
  command,
  ownership: { moves, typedFunctions },
}: {
  readonly file: ZshFileHydration;
  readonly command: SimpleCommandNode;
  readonly ownership: Ownership;
}): Move | null {
  const offset = command.range.start.offset;
  const transfer = moveArguments(command);

  if (!transfer) {
    return null;
  }

  return moveBetweenBindings({
    site: { file, command, offset },
    transfer,
    ownership: { moves, typedFunctions },
  });
}

function moveArguments(command: Pick<SimpleCommandNode, 'syntax'>) {
  const args = command.syntax.arguments.map((word) => literalWord(word));
  const direct = args.map((arg) => ownerVariable(arg, 'from')).find((value) => value !== null);
  const source = command.syntax.arguments.find((argument) => namedKey(argument) === 'from');
  const from = direct ?? (source && variableArgument(source, 'from'));
  const to = args.map((arg) => ownerVariable(arg, 'to')).find((value) => value !== null);

  if (!from || !to || from === to || args.length !== 2) {
    return null;
  }

  return { from, to, direct };
}

function moveBetweenBindings({
  site: { file, command, offset },
  transfer: { from, to, direct },
  ownership: { moves, typedFunctions },
}: {
  readonly site: {
    readonly file: ZshFileHydration;
    readonly command: SimpleCommandNode;
    readonly offset: number;
  };
  readonly transfer: NonNullable<ReturnType<typeof moveArguments>>;
  readonly ownership: Ownership;
}): Move | null {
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

  const binding = ownerAt({ file, binding: from, offset, moves });
  const formal =
    !direct && typedFunctions
      ? parameterAt({ file, binding: from, offset })?.annotation.classReference
      : undefined;
  const formalClass = formal?.access === 'owner' ? formal.className : null;
  const className = binding?.lifetime === 'owner' ? binding.className : formalClass;

  if (!className || ownerAt({ file, binding: to, offset, moves })) {
    return null;
  }

  return {
    from,
    to,
    position: {
      offset: item.range.end.offset,
      scope: site.scope,
      list,
      conditional: afterConditional(file, offset),
    },
    instance: binding?.instance ?? null,
    className,
  };
}
