import type { Token } from '../../lexer';
import { startsProcessSubstitution } from './processSubstitutionStart';

/** 通常の単語かプロセス置換から始まる単語のみを認識する。括弧単独の扱いは各構文が決める。 */
export function startsWord(tokens: readonly Token[], index: number): boolean {
  return tokens[index]?.kind === 'word' || startsProcessSubstitution(tokens, index);
}
