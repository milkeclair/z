import { activeDollarSuffix } from '../../../../zshGrammar/activeDollarSuffix';
import type { Token } from '../../../token';
import { isOperator } from '../../../token';

export type ExpansionOpening = 'dollar' | 'process' | 'none';

/** 隣接する直前トークンから、開始する展開の種類を判定する。 */
export function expansionOpening(previous: Token | null, offset: number): ExpansionOpening {
  if (!previous || previous.range.end.offset !== offset) {
    return 'none';
  }

  if (previous.kind === 'word' && activeDollarSuffix(previous.value)) {
    return 'dollar';
  }

  if (
    (isOperator(previous, 'redirect') && (previous.value === '<' || previous.value === '>')) ||
    (previous.kind === 'word' && (previous.value === '=' || previous.value.endsWith('==')))
  ) {
    return 'process';
  }

  return 'none';
}
