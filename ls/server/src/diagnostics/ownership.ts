import { documentationOf } from '../zshHydrator/documentationOf';
import type { ZshFileHydration } from '../zshHydrator/fileHydration';
import type { FunctionDefinitionNode, SimpleCommandNode, WordNode } from '../zshParser/ast';
import { afterConditional } from './afterConditional';
import { classArguments } from './classArguments';
import { commandName } from './commandName';
import { explicitMove } from './explicitMove';
import { moveCommand } from './moveCommand';
import type { Move, Ownership } from './moveTypes';
import { ownerAt } from './ownerAt';
import { siteAt } from './siteAt';

/** 明示された移動と、関数の所有権引数で消費される変数を記録する。 */
export function classOwnership({
  file,
  commands,
  resolve,
  isUncertain,
}: {
  readonly file: ZshFileHydration;
  readonly commands: readonly SimpleCommandNode[];
  readonly resolve: (name: string, offset: number) => FunctionDefinitionNode | null;
  readonly isUncertain: (word: WordNode) => boolean;
}): Ownership {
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
    const name = commandName(command);

    if (!name) {
      continue;
    }

    const offset = command.range.start.offset;

    if (name === 'z.cls.owner.move') {
      const move = explicitMove({ file, command, ownership: { moves, typedFunctions } });

      if (move) {
        moves.push(move);
      }

      continue;
    }

    const target = resolve(name, offset);

    if (target) {
      recordConsumedArguments({ site: { file, command, moves }, target, isUncertain });
    }
  }

  return { moves, typedFunctions };
}

function recordConsumedArguments({
  site: { file, command, moves },
  target,
  isUncertain,
}: {
  readonly site: {
    readonly file: ZshFileHydration;
    readonly command: SimpleCommandNode;
    readonly moves: Move[];
  };
  readonly target: FunctionDefinitionNode;
  readonly isUncertain: (word: WordNode) => boolean;
}) {
  const offset = command.range.start.offset;

  const consumed = classArguments({ command, definition: target, isUncertain }).flatMap(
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
    const binding = ownerAt({ file, binding: from, offset, moves });

    if (binding?.lifetime !== 'owner' || binding.className !== className) {
      continue;
    }

    moves.push({
      from,
      to: null,
      position: {
        offset: item.range.end.offset,
        scope: site.scope,
        list,
        conditional: afterConditional(file, offset),
      },
      instance: binding.instance,
      className: binding.className,
    });
  }
}
