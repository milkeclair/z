import { literalWord } from '../shellSemantics/literalWord';
import { simpleParameter } from '../shellSemantics/simpleParameter';
import type { WordNode } from '../zshParser/ast';
import type { ResolutionContext } from './resolutionContext';

export function uncertainWord(
  word: WordNode,
  context: Pick<ResolutionContext, 'declarations' | 'environment'>,
): boolean {
  const environment = context.environment;
  const literal = literalWord(word);

  if (literal !== null) {
    if (
      word.quoteKind === 'none' &&
      (context.declarations.globalAliases.has(literal) ||
        (environment.kind === 'available' && environment.symbols.globalAliases.has(literal)))
    ) {
      return true;
    }

    return word.quoteKind === 'none' && [...word.raw].some((char) => '*?[{~('.includes(char));
  }

  if (word.quoteKind !== 'double') {
    return true;
  }

  return word.parts.some((part) => {
    if (part.kind !== 'parameterExpansion') {
      return false;
    }

    const parameter = simpleParameter(part.raw);

    return parameter === null || parameter === '@';
  });
}
