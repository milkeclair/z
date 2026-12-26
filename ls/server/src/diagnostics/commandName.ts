import { commandDispatch } from '../shellSemantics/commandDispatch';
import { literalWord } from '../shellSemantics/literalWord';
import type { SimpleCommandNode } from '../zshParser/ast';

export function commandName(command: Pick<SimpleCommandNode, 'syntax'>): string | null {
  return command.syntax.commandName &&
    commandDispatch(command.syntax.precommandModifiers).mode === 'default'
    ? literalWord(command.syntax.commandName.word)
    : null;
}
