import { decodeLiteral } from '../embeddedSource/literal';
import type { WordNode, WordPartNode } from '../zshParser/ast';
import { classReferenceBinding } from './classReferenceBinding';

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
export function classMemberReference(
  word: WordNode,
): { readonly binding: string; readonly member: string } | null {
  const index = word.parts.findIndex((part) => part.kind !== 'stringLiteral');
  const part = word.parts[index];

  if (!part || staticText(word, word.parts.slice(0, index)) !== '') {
    return null;
  }

  const binding = classReferenceBinding(part);

  if (!binding) {
    return null;
  }

  const suffix = staticText(word, word.parts.slice(index + 1));

  return suffix && /^\.[A-Za-z0-9_.]+$/.test(suffix) ? { binding, member: suffix.slice(1) } : null;
}
