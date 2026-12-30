import { readVariableName } from '../zshGrammar/variableName';

export function variableName(value: string | null): string | null {
  return value && readVariableName(value) === value.length ? value : null;
}
