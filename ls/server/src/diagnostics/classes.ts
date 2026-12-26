import { decodeLiteral } from '../embeddedSource/literal';
import type {
  ClassAttribute,
  ClassDefinition,
  ClassFileHydration,
  ClassInstance,
  ClassMethod,
} from '../zshHydrator/classes';
import type { ZshFileHydration } from '../zshHydrator/fileHydration';
import type { WordNode, WordPartNode } from '../zshParser/ast';
import { ClassContracts } from './classContracts';
import { type ClassReferenceIssue, Ownership } from './ownership';

export type ClassCommandTarget = {
  readonly definition: ClassDefinition;
  // selfは所有クラスを確定できても、呼び出すインスタンスは実行時に決まる。
  readonly instance: ClassInstance | null;
  readonly member: ClassMethod | ClassAttribute;
  readonly operation: 'method' | 'get' | 'set';
};
function staticText(word: WordNode, parts: readonly WordPartNode[]): string | null {
  return parts.reduce<string | null>((text, part) => {
    if (text === null || part.kind !== 'stringLiteral') {
      return null;
    }

    const segment: WordNode = { ...word, range: part.range, raw: part.value, parts: [part] };
    const value = decodeLiteral(segment, 'editing')?.text;

    return value === undefined ? null : text + value;
  }, '');
}

/** インスタンスIDを展開する変数と、リテラルで書かれたメンバー名を取得する。 */
function classMemberReference(
  word: WordNode,
): { readonly binding: string; readonly member: string } | null {
  const index = word.parts.findIndex((part) => part.kind !== 'stringLiteral');
  const part = word.parts[index];

  if (!part || staticText(word, word.parts.slice(0, index)) !== '') {
    return null;
  }

  const binding = ClassContracts.referenceBinding(part);

  if (!binding) {
    return null;
  }

  const suffix = staticText(word, word.parts.slice(index + 1));

  return suffix && /^\.[A-Za-z0-9_.]+$/.test(suffix) ? { binding, member: suffix.slice(1) } : null;
}

function attributeOperation(name: string) {
  if (name.endsWith('.get')) {
    return 'get';
  }

  if (name.endsWith('.set')) {
    return 'set';
  }

  return null;
}

function memberTarget(
  definition: ClassDefinition,
  name: string,
  instance: ClassInstance | null,
): ClassCommandTarget | null {
  const method = definition.methods.find((candidate) => candidate.name === name);

  if (method) {
    return { definition, instance, member: method, operation: 'method' };
  }

  const operation = attributeOperation(name);

  if (!operation) {
    return null;
  }

  const attributeName = name.slice(0, -operation.length - 1);
  const attribute = definition.attributes.find((candidate) => candidate.name === attributeName);

  return attribute ? { definition, instance, member: attribute, operation } : null;
}

function memberRequiresWrite(target: ClassCommandTarget): boolean {
  return (
    target.operation === 'set' ||
    (target.member.kind === 'classMethod' && target.member.access === 'write')
  );
}

/** 呼び出し位置で有効な所有参照と、引数の契約で許可された操作を解決する。 */
function resolveInstanceCommand(
  file: ZshFileHydration,
  word: WordNode,
  reference: NonNullable<ReturnType<typeof classMemberReference>>,
  files: readonly ClassFileHydration[],
  ownership: Ownership,
):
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
    ? ClassContracts.parameterAt(file, reference.binding, offset)?.annotation.classReference
    : undefined;

  if (parameter?.access === 'owner') {
    return null;
  }

  const binding = parameter
    ? null
    : Ownership.ownerAt(file, reference.binding, offset, ownership.moves);
  const className = parameter?.className ?? binding?.className;

  if (!className) {
    return null;
  }

  if (binding?.state === 'maybe-uninitialized') {
    return {
      code: 'class-reference-uninitialized',
      message: name + ' may refer to an uninitialized instance.',
    };
  }

  if (binding?.state === 'moved' || binding?.state === 'maybe-moved') {
    return {
      code: 'class-reference-moved',
      message:
        name +
        (binding.state === 'moved'
          ? ' uses a reference whose ownership was moved.'
          : ' uses a reference whose ownership may have moved.'),
    };
  }

  return resolveMember(
    { name, className, member: reference.member, instance: binding?.instance ?? null },
    files,
    parameter?.access,
  );
}

type MemberLookup = {
  readonly name: string;
  readonly className: string;
  readonly member: string;
  readonly instance: ClassInstance | null;
};

function resolveMember(
  { name, className, member, instance }: MemberLookup,
  files: readonly ClassFileHydration[],
  access?: 'read' | 'write',
): ReturnType<typeof resolveInstanceCommand> {
  for (const file of files.toReversed()) {
    const definition = file.definitions.findLast(
      (candidate) => candidate.name === className && candidate.state === 'published',
    );

    if (definition) {
      const target = memberTarget(definition, member, instance);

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

function classDeclarations(file: ClassFileHydration) {
  return [
    ...file.definitions.map((definition) => definition.declaration),
    ...file.instances.map((instance) => instance.declaration),
  ];
}

/** クラス宣言とインスタンスの束縛が同じノードを参照する間だけ、解決コンテキストを再利用する。 */
function sameClassFiles(
  left: readonly ClassFileHydration[],
  right: readonly ClassFileHydration[],
): boolean {
  const previous = left.flatMap(classDeclarations);
  const next = right.flatMap(classDeclarations);

  return previous.length === next.length && previous.every((node, index) => node === next[index]);
}

export const ClassMembers = {
  reference: classMemberReference,
  target: memberTarget,
  requiresWrite: memberRequiresWrite,
  resolve: resolveInstanceCommand,
  sameClassFiles,
};
