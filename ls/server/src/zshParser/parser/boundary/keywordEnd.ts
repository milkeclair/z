import type { Token } from '../../lexer';
import { bareWordText } from './bareWord';

/** 入れ子のリストを、引用されていない指定の予約語または入力末尾で止める。 */
export function endAtKeyword(...words: readonly string[]) {
  return (token: Token): boolean => {
    const keyword = bareWordText(token);

    return token.kind === 'eof' || (keyword !== null && words.includes(keyword));
  };
}
