import type { SimpleCommandNode, WordNode } from '../../zshParser/ast';

export function methodArguments(
  command: Pick<SimpleCommandNode, 'syntax'>,
): { readonly body: WordNode | null } | null {
  return command.syntax.arguments.length <= 2
    ? { body: command.syntax.arguments[1] ?? null }
    : null;
}
