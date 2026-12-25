import { identifier } from './identifier';

export function simpleParameter(raw: string): string | null {
  const name = raw[1] === '{' && raw.endsWith('}') ? raw.slice(2, -1) : raw.slice(1);

  if (!raw.startsWith('$')) {
    return null;
  }

  if (
    name === '@' ||
    name === '*' ||
    identifier(name) ||
    (name.length > 0 && [...name].every((char) => char >= '0' && char <= '9'))
  ) {
    return name;
  }

  const bracket = name.indexOf('[');

  return bracket > 0 &&
    name.endsWith(']') &&
    identifier(name.slice(0, bracket)) &&
    identifier(name.slice(bracket + 1, -1))
    ? name.slice(bracket + 1, -1)
    : null;
}
