import type { CallScope } from '../functionResolution/resolveDefinition';
import type { ClassDefinition } from '../zshHydrator/contracts';
import type { ZshFileHydration } from '../zshHydrator/fileHydration';
import type { WordNode } from '../zshParser/ast';
import { memberRequiresWrite } from './memberRequiresWrite';
import { type ClassCommandTarget, memberTarget } from './memberTarget';
import type { ClassReferenceIssue } from './moveTypes';
import { owningClass } from './owningClass';

/** 実際の所有メソッドが分かるself参照だけを、共有するメンバー宣言へ結び付ける。 */
export function resolveSelfCommand({
  file,
  word,
  name,
  scopes,
}: {
  readonly file: ZshFileHydration;
  readonly word: Pick<WordNode, 'range'>;
  readonly name: string;
  readonly scopes: readonly CallScope[];
}):
  | {
      readonly definition: ClassDefinition;
      readonly name: string;
      readonly target: ClassCommandTarget | null;
    }
  | ClassReferenceIssue
  | null {
  const owner = owningClass({ file, offset: word.range.start.offset, scopes });

  if (!owner) {
    return null;
  }

  const target = memberTarget({ definition: owner.definition, name, instance: null });
  const commandName = '$self.' + name;

  if (owner.method.access === 'read' && target && memberRequiresWrite(target)) {
    return {
      code: 'class-readonly-write',
      message: commandName + ' requires write access in a read-only method.',
    };
  }

  return { definition: owner.definition, name: commandName, target };
}
