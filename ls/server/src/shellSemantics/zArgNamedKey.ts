import type { SimpleCommandNode } from '../zshParser/ast';
import { literalWord } from './literalWord';

export function zArgNamedKey({ syntax }: SimpleCommandNode): string | null {
  const argument = syntax.arguments[0];

  return argument && syntax.commandName && literalWord(syntax.commandName.word) === 'z.arg.named'
    ? literalWord(argument)
    : null;
}
