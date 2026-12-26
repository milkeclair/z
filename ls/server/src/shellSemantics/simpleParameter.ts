import { readDecimal } from '../zshGrammar/decimal';
import { readVariableName } from '../zshGrammar/variableName';

export function simpleParameter(raw: string): string | null {
  const name = raw[1] === '{' && raw.endsWith('}') ? raw.slice(2, -1) : raw.slice(1);

  if (!raw.startsWith('$')) {
    return null;
  }

  if (
    name === '@' ||
    name === '*' ||
    readVariableName(name) === name.length ||
    readDecimal(name) === name.length
  ) {
    return name;
  }

  const bracket = name.indexOf('[');

  return bracket > 0 &&
    name.endsWith(']') &&
    readVariableName(name) === bracket &&
    readVariableName(name, { start: bracket + 1 }) === name.length - 1
    ? name.slice(bracket + 1, -1)
    : null;
}
