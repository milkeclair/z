import { readParameterReference } from '../zshGrammar/parameterReference';

export function simpleParameter(raw: string): string | null {
  const reference = readParameterReference(raw);

  if (!reference) {
    return null;
  } else if (reference.kind === 'subscript') {
    return reference.keyKind === 'named' ? reference.key : null;
  } else {
    return reference.name;
  }
}
