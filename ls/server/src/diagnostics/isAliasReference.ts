import type { WordNode } from '../zshParser/ast';
import type { ResolutionContext } from './resolutionContext';

type StaticCommandName = {
  readonly value: string;
  readonly raw: string;
  readonly quoteKind: WordNode['quoteKind'];
};

export function isAliasReference(
  name: StaticCommandName,
  { declarations, environment }: Pick<ResolutionContext, 'declarations' | 'environment'>,
): boolean {
  if (name.quoteKind !== 'none' || name.raw !== name.value) {
    return false;
  }

  const value = name.value;
  const suffix = value.slice(value.lastIndexOf('.') + 1);
  const hasSuffix = value.includes('.');

  return (
    declarations.aliases.has(value) ||
    declarations.globalAliases.has(value) ||
    (hasSuffix && declarations.suffixAliases.has(suffix)) ||
    (environment.kind === 'available' &&
      (environment.symbols.aliases.has(value) ||
        environment.symbols.globalAliases.has(value) ||
        (hasSuffix && environment.symbols.suffixAliases.has(suffix))))
  );
}
