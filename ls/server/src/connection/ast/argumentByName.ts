import type { FunctionParameter } from '../../zshHydrator/contracts';

export function argumentByName(
  parameters: readonly FunctionParameter[],
  name: string | null,
): FunctionParameter | null {
  if (name === null) {
    return null;
  }

  const position = Number(name);

  return (
    parameters.find((arg) =>
      arg.kind === 'positional' ? arg.position === position : arg.name === name,
    ) ?? null
  );
}
