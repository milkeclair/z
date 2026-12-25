import { hereDocDelimiter } from '../zshGrammar/delimiters';
import type { WordNode } from '../zshParser/ast';

export function literalWord(word: WordNode, end = word.raw.length): string | null {
  if (word.parts.some((part) => part.kind !== 'stringLiteral')) {
    return null;
  }

  return hereDocDelimiter(word.raw.slice(0, end)).delimiter;
}
