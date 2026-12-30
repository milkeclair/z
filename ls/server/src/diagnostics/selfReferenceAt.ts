import type { CallScope } from '../functionResolution/resolveDefinition';
import type { ZshFileHydration } from '../zshHydrator/fileHydration';
import { owningClass } from './owningClass';

/** メソッドのselfを通常関数へ渡すときも、宣言された権限を保つ。 */
export function selfReferenceAt({
  file,
  offset,
  scopes,
}: {
  readonly file: ZshFileHydration;
  readonly offset: number;
  readonly scopes: readonly CallScope[];
}) {
  const owner = owningClass({ file, offset, scopes });

  return owner ? { className: owner.definition.name, access: owner.method.access } : null;
}
