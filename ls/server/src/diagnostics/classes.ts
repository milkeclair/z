import type { ClassDefinition, ClassFileHydration, ClassInstance } from '../zshHydrator/contracts';
import type { ZshFileHydration } from '../zshHydrator/fileHydration';
import type { WordNode } from '../zshParser/ast';
import type { classMemberReference } from './classMemberReference';
import { memberRequiresWrite } from './memberRequiresWrite';
import { type ClassCommandTarget, memberTarget } from './memberTarget';
import type { ClassReferenceIssue, Ownership } from './moveTypes';
import { ownerAt } from './ownerAt';
import { parameterAt } from './parameterAt';

type InstanceCall = {
  readonly file: ZshFileHydration;
  readonly word: Pick<WordNode, 'range'>;
  readonly reference: NonNullable<ReturnType<typeof classMemberReference>>;
  readonly files: readonly ClassFileHydration[];
  readonly ownership: Ownership;
};

/** 呼び出し位置で有効な所有参照と、引数の契約で許可された操作を解決する。 */
export function resolveInstanceCommand({ file, word, reference, files, ownership }: InstanceCall):
  | {
      readonly definition: ClassDefinition;
      readonly name: string;
      readonly target: ClassCommandTarget | null;
    }
  | ClassReferenceIssue
  | null {
  const offset = word.range.start.offset;
  const name = '$' + reference.binding + '.' + reference.member;
  const parameter = ownership.typedFunctions
    ? parameterAt({ file, binding: reference.binding, offset })?.annotation.classReference
    : undefined;

  if (parameter?.access === 'owner') {
    return null;
  }

  const binding = parameter
    ? null
    : ownerAt({ file, binding: reference.binding, offset, moves: ownership.moves });
  const className = parameter?.className ?? binding?.className;

  if (!className) {
    return null;
  }

  if (binding?.lifetime === 'maybe-uninitialized') {
    return {
      code: 'class-reference-uninitialized',
      message: name + ' may refer to an uninitialized instance.',
    };
  }

  if (binding?.lifetime === 'moved' || binding?.lifetime === 'maybe-moved') {
    return {
      code: 'class-reference-moved',
      message:
        name +
        (binding.lifetime === 'moved'
          ? ' uses a reference whose ownership was moved.'
          : ' uses a reference whose ownership may have moved.'),
    };
  }

  return resolveMember({
    lookup: { name, className, member: reference.member, instance: binding?.instance ?? null },
    files,
    access: parameter?.access,
  });
}

type MemberLookup = {
  readonly name: string;
  readonly className: string;
  readonly member: string;
  readonly instance: ClassInstance | null;
};

function resolveMember({
  lookup: { name, className, member, instance },
  files,
  access,
}: {
  readonly lookup: MemberLookup;
  readonly files: readonly ClassFileHydration[];
  readonly access?: 'read' | 'write';
}): ReturnType<typeof resolveInstanceCommand> {
  for (const file of files.toReversed()) {
    const definition = file.definitions.findLast(
      (candidate) => candidate.name === className && candidate.publication === 'published',
    );

    if (definition) {
      const target = memberTarget({ definition, name: member, instance });

      if (access === 'read' && target && memberRequiresWrite(target)) {
        return {
          code: 'class-readonly-write',
          message: name + ' requires write access to the instance.',
        };
      }

      return { definition, name, target };
    }
  }

  return null;
}
