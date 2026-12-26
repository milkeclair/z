import type { SimpleCommandSemantic, SimpleCommandSyntax } from '../../../../ast';

const Dot = '.';
const Source = 'source';

export function createSourceSemantic(
  syntax: Pick<SimpleCommandSyntax, 'commandName' | 'arguments'>,
): SimpleCommandSemantic | null {
  const value = syntax.commandName?.value;

  if (value === Source || value === Dot) {
    return {
      role: 'source',
      source: {
        form: value === Source ? 'source' : 'dot',
        target: syntax.arguments[0] ?? null,
      },
    };
  } else {
    return null;
  }
}
