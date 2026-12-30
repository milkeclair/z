import type { CallScope } from '../functionResolution/resolveDefinition';
import type { ClassReferenceType } from '../zshHydrator/contracts';
import type { ZshFileHydration } from '../zshHydrator/fileHydration';
import type { FunctionDefinitionNode, SimpleCommandNode, WordNode } from '../zshParser/ast';
import { classArguments } from './classArguments';
import type { ClassReferenceIssue, Ownership } from './moveTypes';
import { ownerAt } from './ownerAt';
import { parameterAt } from './parameterAt';
import { selfReferenceAt } from './selfReferenceAt';

/** 引数コメントの契約を、呼び出し場所で分かるインスタンスと照合する。 */
type ArgumentContext = {
  readonly call: { readonly command: SimpleCommandNode; readonly target: FunctionDefinitionNode };
  readonly file: ZshFileHydration;
  readonly ownership: Ownership;
  readonly scopes: readonly CallScope[];
  readonly isUncertain: (word: WordNode) => boolean;
};

function argumentType({
  context: { file, scopes, ownership },
  binding,
  offset,
}: {
  readonly context: Pick<ArgumentContext, 'file' | 'scopes' | 'ownership'>;
  readonly binding: string;
  readonly offset: number;
}) {
  if (binding === 'self') {
    return selfReferenceAt({ file, offset, scopes });
  }

  return ownership.typedFunctions
    ? parameterAt({ file, binding, offset })?.annotation.classReference
    : undefined;
}

export function classArgumentIssue({
  call: { command, target },
  file,
  ownership,
  scopes,
  isUncertain,
}: ArgumentContext): ClassReferenceIssue | null {
  const offset = command.range.start.offset;

  for (const { type, binding, literal, ownerName } of classArguments({
    command,
    definition: target,
    isUncertain,
  })) {
    if (isInvalidLiteral(type.access, literal)) {
      return {
        code: 'class-argument-type',
        message: 'Expected a reference of type ' + type.className + '<' + type.access + '>.',
      };
    }

    if (!binding) {
      continue;
    }

    const parameter = argumentType({ context: { file, scopes, ownership }, binding, offset });
    const owner = parameter ? null : ownerAt({ file, binding, offset, moves: ownership.moves });

    const issue = ownerIssue({
      owner,
      binding,
      isNameRequired: type.access === 'owner' && !ownerName,
    });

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

function ownerType(owner: ReturnType<typeof ownerAt>): ClassReferenceType | null {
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

function ownerIssue({
  owner,
  binding,
  isNameRequired,
}: {
  readonly owner: ReturnType<typeof ownerAt>;
  readonly binding: string;
  readonly isNameRequired: boolean;
}): ClassReferenceIssue | null {
  if (owner?.lifetime === 'maybe-uninitialized') {
    return {
      code: 'class-reference-uninitialized',
      message: binding + ' may refer to an uninitialized instance.',
    };
  }

  if (owner?.lifetime === 'moved' || owner?.lifetime === 'maybe-moved') {
    return {
      code: 'class-reference-moved',
      message: binding + (owner.lifetime === 'moved' ? ' was moved.' : ' may have moved.'),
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
