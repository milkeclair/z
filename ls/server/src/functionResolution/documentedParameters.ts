import type { FunctionParameter } from '../zshHydrator';
import { documentationOf } from '../zshHydrator';
import type { FunctionDefinitionNode } from '../zshParser/ast';

/** 表示用に並べ替えず、宣言位置と同じ順序で呼び出しの契約を取得する。 */
export function documentedParameters(
  definition: FunctionDefinitionNode,
): readonly FunctionParameter[] {
  return (documentationOf(definition)?.parameters ?? []).map(({ parameter }) => parameter);
}
