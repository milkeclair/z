import { findDelimitedTokenEnd } from '../../source/delimitedTokenEnd';
import type { TokenTextSource } from '../../source/tokenTextIndex';
import { isOperator } from '../../token';

/** コマンド名の後では、対応する閉じ括弧を持つ先頭の括弧をglobの単語として扱える。 */
export function isParenthesizedWordStart(source: TokenTextSource, index: number): boolean {
  return (
    isOperator(source.tokens[index], 'leftParen') &&
    findDelimitedTokenEnd({
      source,
      index,
      kind: 'paren',
    }) !== null
  );
}
