import type { WordNode } from '../zshParser/ast';
import { classReferenceBinding } from './classReferenceBinding';

/** 静的に追跡できる単一の変数展開を、名前付き引数も含めて取得する。 */
export function variableArgument(word: WordNode, key?: string): string | null {
  const part = word.parts.find((entry) => entry.kind !== 'stringLiteral');
  const binding = part && classReferenceBinding(part);

  if (!part || !binding) {
    return null;
  }

  const start = word.range.start.offset;
  const expansion = word.raw.slice(part.range.start.offset - start, part.range.end.offset - start);
  const prefix = key ? key + '=' : '';
  const value = prefix + expansion;
  const quotedExpansion = prefix + '"' + expansion + '"';

  return word.raw === value ||
    word.raw === '"' + value + '"' ||
    word.raw === quotedExpansion ||
    word.raw === '"' + quotedExpansion + '"'
    ? binding
    : null;
}
