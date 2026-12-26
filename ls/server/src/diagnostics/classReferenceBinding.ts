import type { WordPartNode } from '../zshParser/ast';
import { positionalPattern } from './positionalPattern';
import { variableName } from './variableName';

/** インスタンス参照として静的に追跡できる変数名または位置引数番号を取得する。 */
export function classReferenceBinding(part: WordPartNode): string | null {
  if (part.kind === 'variableReference') {
    return part.name.value;
  }

  if (part.kind !== 'parameterExpansion') {
    return null;
  }

  const name =
    part.raw[1] === '{' && part.raw.endsWith('}') ? part.raw.slice(2, -1) : part.raw.slice(1);

  return part.raw.startsWith('$') && (variableName(name) || positionalPattern.test(name))
    ? name
    : null;
}
