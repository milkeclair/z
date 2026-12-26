import type { CallScope } from '../functionResolution/resolveDefinition';
import type { ClassReferenceType } from '../zshHydrator/documentation/types';
import type { ZshFileHydration } from '../zshHydrator/fileHydration';
import type { FunctionDefinitionNode, SimpleCommandNode, WordNode } from '../zshParser/ast';
import { ClassContracts } from './classContracts';
import { type ClassReferenceIssue, Ownership } from './ownership';
import { Self } from './self';

/** 引数コメントの契約を、呼び出し場所で分かるインスタンスと照合する。 */
type ArgumentContext = {
  readonly command: SimpleCommandNode;
  readonly file: ZshFileHydration;
  readonly target: FunctionDefinitionNode;
  readonly ownership: Ownership;
  readonly scopes: readonly CallScope[];
  readonly isUncertain: (word: WordNode) => boolean;
};

function argumentType(
  { file, scopes, ownership }: Pick<ArgumentContext, 'file' | 'scopes' | 'ownership'>,
  binding: string,
  offset: number,
) {
  if (binding === 'self') {
    return Self.referenceAt(file, offset, scopes);
  }

  return ownership.typedFunctions
    ? ClassContracts.parameterAt(file, binding, offset)?.annotation.classReference
    : undefined;
}

export function classArgumentIssue({
  command,
  file,
  target,
  ownership,
  scopes,
  isUncertain,
}: ArgumentContext): ClassReferenceIssue | null {
  const offset = command.range.start.offset;

  for (const { type, binding, literal, ownerName } of ClassContracts.arguments(
    command,
    target,
    isUncertain,
  )) {
    if (isInvalidLiteral(type.access, literal)) {
      return {
        code: 'class-argument-type',
        message: 'Expected a reference of type ' + type.className + '<' + type.access + '>.',
      };
    }

    if (!binding) {
      continue;
    }

    const parameter = argumentType({ file, scopes, ownership }, binding, offset);
    const owner = parameter ? null : Ownership.ownerAt(file, binding, offset, ownership.moves);

    const issue = ownerIssue(owner, binding, type.access === 'owner' && !ownerName);

    if (issue) {
      return issue;
    }

    const actual = parameter ?? ownerType(owner);

    if (actual && !allowsAccess(actual, type)) {
      return {
        code: 'class-argument-type',
        message: `Expected ${type.className}<${type.access}> for ${binding}, received ${actual.className}<${actual.access}>.`,
      };
    }
  }

  return null;
}

function ownerType(owner: ReturnType<typeof Ownership.ownerAt>): ClassReferenceType | null {
  return owner ? { className: owner.className, access: 'owner' } : null;
}

function isInvalidLiteral(access: ClassReferenceType['access'], literal: string | null) {
  return access !== 'owner' && literal !== null && !literal.startsWith('z_cls_');
}

function allowsAccess(actual: ClassReferenceType, expected: ClassReferenceType) {
  return (
    actual.className === expected.className &&
    (expected.access !== 'owner' || actual.access === 'owner') &&
    (expected.access !== 'write' || actual.access !== 'read')
  );
}

function ownerIssue(
  owner: ReturnType<typeof Ownership.ownerAt>,
  binding: string,
  isNameRequired: boolean,
): ClassReferenceIssue | null {
  if (owner?.state === 'maybe-uninitialized') {
    return {
      code: 'class-reference-uninitialized',
      message: binding + ' may refer to an uninitialized instance.',
    };
  }

  if (owner?.state === 'moved' || owner?.state === 'maybe-moved') {
    return {
      code: 'class-reference-moved',
      message: binding + (owner.state === 'moved' ? ' was moved.' : ' may have moved.'),
    };
  }

  if (isNameRequired && owner) {
    return {
      code: 'class-owner-required',
      message: 'Pass the variable name ' + binding + ' to transfer its ownership.',
    };
  }

  return null;
}
