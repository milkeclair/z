import { unquoteWord } from '../zshGrammar/delimiters';
import type { WordNode } from '../zshParser/ast';

export function literalWord(
  word: Pick<WordNode, 'raw' | 'parts'>,
  end = word.raw.length,
): string | null {
  if (word.parts.some((part) => part.kind !== 'stringLiteral')) {
    return null;
  }

  return unquoteWord(word.raw.slice(0, end));
}
