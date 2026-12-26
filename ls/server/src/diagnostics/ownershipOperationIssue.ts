import { literalWord } from '../shellSemantics/literalWord';
import { namedKey } from '../shellSemantics/namedKey';
import type { ZshFileHydration } from '../zshHydrator/fileHydration';
import type { SimpleCommandNode } from '../zshParser/ast';
import { commandName } from './commandName';
import type { ClassReferenceIssue, Ownership } from './moveTypes';
import { ownerAt } from './ownerAt';
import { ownerVariable } from './ownerVariable';
import { parameterAt } from './parameterAt';
import { variableArgument } from './variableArgument';

/** 所有権を必要とする操作を、静的に特定できる変数名から検証する。 */
export function ownershipOperationIssue({
  file,
  command,
  ownership,
}: {
  readonly file: ZshFileHydration;
  readonly command: SimpleCommandNode;
  readonly ownership: Ownership;
}): ClassReferenceIssue | null {
  const name = commandName(command);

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
  const explicitName = key ? ownerVariable(literal, key) : literal;
  const binding = explicitName ?? variableArgument(argument, key);

  if (!binding) {
    return null;
  }

  const offset = command.range.start.offset;
  const reference = ownership.typedFunctions
    ? parameterAt({ file, binding, offset })?.annotation.classReference
    : undefined;

  if (reference && reference.access !== 'owner') {
    return {
      code: 'class-owner-required',
      message: name + ' requires ownership of ' + binding + '.',
    };
  }

  const lifetime = ownerAt({ file, binding, offset, moves: ownership.moves })?.lifetime;

  if (lifetime === 'moved' || lifetime === 'maybe-moved') {
    return {
      code: 'class-reference-moved',
      message:
        name +
        ' uses the reference ' +
        binding +
        (lifetime === 'moved' ? ' whose ownership was moved.' : ' whose ownership may have moved.'),
    };
  }

  return null;
}
