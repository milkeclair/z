import { variableName } from './variableName';

export function ownerVariable(arg: string | null, name: string): string | null {
  if (!arg?.startsWith(name + '=')) {
    return null;
  }

  return variableName(arg.slice(name.length + 1));
}
