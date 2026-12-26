import type { SimpleCommandNode } from '../../zshParser/ast';
import type { ClassInformation, HydratedClassCommand } from './types';

/** クラスでの役割を示す種別から、付加情報の型を絞り込む。 */
function hasClassInformation(node: SimpleCommandNode): node is HydratedClassCommand {
  if (!('hydration' in node) || typeof node.hydration !== 'object' || node.hydration === null) {
    return false;
  }

  const information = node.hydration;

  return (
    'kind' in information &&
    'name' in information &&
    typeof information.name === 'string' &&
    (information.kind === 'classDefinition' ||
      information.kind === 'classAttribute' ||
      information.kind === 'classMethod' ||
      information.kind === 'classInstance')
  );
}

/** 汎用の構文ノード型を変えず、クラスの意味情報を取得する。 */
export function classInformationOf(node: SimpleCommandNode): ClassInformation | null {
  return hasClassInformation(node) ? node.hydration : null;
}
