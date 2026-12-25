import { again, done, loop } from '../../util/loop';
import type { Token } from '../token';

/** 開き区切りが閉じていない場合、回復に使う次の行境界を探す。 */
export function findLineBoundaryIndex(tokens: readonly Token[], index: number): number {
  return loop(index, (cursor) => {
    const token = tokens[cursor];

    return token && token.kind !== 'eof' && token.kind !== 'newline'
      ? again(cursor + 1)
      : done(cursor);
  });
}
