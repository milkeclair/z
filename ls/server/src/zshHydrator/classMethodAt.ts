import { lowerBound } from '../util/search';
import type { FunctionDefinitionNode } from '../zshParser/ast';
import type { ClassFileHydration, ClassMethod } from './contracts';

/** 診断時にクラスのコマンドを再解釈せず、メソッドの引数の所有関係を調べる。 */
export function classMethodAt({
  classes,
  scope,
  offset,
}: {
  readonly classes: ClassFileHydration;
  readonly scope: FunctionDefinitionNode | null;
  readonly offset: number;
}): ClassMethod | null {
  const methods = classes.methodScopes.get(scope) ?? [];

  const index = lowerBound(methods.length, (index) => methods[index].range.start.offset <= offset);
  const entry = methods[index - 1];

  return entry && offset < entry.range.end.offset ? entry.method : null;
}
