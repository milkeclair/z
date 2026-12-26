import type { ParameterReference } from '../../zshGrammar/parameterReference';

/** hoverでは名前付き変数は別名解決に委ね、静的な添字は引数名として扱う。 */
export function parameterName(reference: ParameterReference | null): string | null {
  if (!reference || reference.kind === 'named') {
    return null;
  } else {
    return reference.kind === 'subscript' ? reference.key : reference.name;
  }
}
