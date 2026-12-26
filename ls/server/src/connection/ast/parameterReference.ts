import { readDecimal } from '../../zshGrammar/decimal';
import { readVariableName } from '../../zshGrammar/variableName';

export function parameterName(raw: string): string | null {
  if (!raw.startsWith('$')) {
    return null;
  }

  const name = raw[1] === '{' && raw.endsWith('}') ? raw.slice(2, -1) : raw.slice(1);

  if (name === '@' || name === '*' || readDecimal(name) === name.length) {
    return name;
  }

  const bracket = name.indexOf('[');

  if (bracket > 0 && name.endsWith(']') && readVariableName(name) === bracket) {
    const key = name.slice(bracket + 1, -1);

    if (isSubscriptKey(key)) {
      return key;
    }
  }

  return null;
}

/** hoverでは数字から始まる配列添字も引数へ対応付ける。 */
function isSubscriptKey(key: string): boolean {
  const digitsEnd = readDecimal(key);

  return (
    digitsEnd === key.length || readVariableName(key, { start: digitsEnd ?? 0 }) === key.length
  );
}
