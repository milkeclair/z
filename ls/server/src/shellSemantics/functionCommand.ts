import type { SimpleCommandNode } from '../zshParser/ast';

export function functionCommand(command: SimpleCommandNode): boolean {
  return !command.syntax.precommandModifiers.some(
    (modifier) => modifier.type === 'builtin' || modifier.type === 'command',
  );
}
