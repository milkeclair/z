import { readDecimal } from './decimal';
import { readVariableName } from './variableName';

export type ParameterReference =
  | {
      readonly kind: 'named' | 'positional' | 'all';
      readonly name: string;
      readonly braced: boolean;
    }
  | {
      readonly kind: 'subscript';
      readonly base: string;
      readonly key: string;
      readonly keyKind: 'named' | 'numeric' | 'mixed';
    };

function keyKind(key: string): 'named' | 'numeric' | 'mixed' | null {
  const digits = readDecimal(key);

  if (digits === key.length) {
    return 'numeric';
  } else if (readVariableName(key, { start: digits ?? 0 }) === key.length) {
    return digits === null ? 'named' : 'mixed';
  } else {
    return null;
  }
}

function readSubscript(name: string): ParameterReference | null {
  const bracket = name.indexOf('[');

  if (bracket <= 0 || !name.endsWith(']') || readVariableName(name) !== bracket) {
    return null;
  }

  const key = name.slice(bracket + 1, -1);
  const kind = keyKind(key);

  return kind ? { kind: 'subscript', base: name.slice(0, bracket), key, keyKind: kind } : null;
}

/** 静的なパラメータ参照だけを分類する。展開の評価や引数との対応付けは行わない。 */
export function readParameterReference(raw: string): ParameterReference | null {
  const text = raw.replaceAll('\\\n', '');

  if (!text.startsWith('$')) {
    return null;
  }

  const braced = text[1] === '{' && text.endsWith('}');
  const name = braced ? text.slice(2, -1) : text.slice(1);

  if (name === '@' || name === '*') {
    return { kind: 'all', name, braced };
  } else if (readDecimal(name) === name.length) {
    return { kind: 'positional', name, braced };
  } else if (readVariableName(name) === name.length) {
    return { kind: 'named', name, braced };
  } else {
    return readSubscript(name);
  }
}
