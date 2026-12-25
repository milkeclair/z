import type { Cursor } from '../../cursor';
import { advanceCursor, eof } from '../../cursor';
import { scan } from '../../scan';
import type { ReadResult } from './result';

/** 位置だけを進め、読み終えた区間の原文を一度だけ取得する。 */
export function readTextWhile({
  cursor,
  shouldContinue,
}: {
  readonly cursor: Cursor;
  readonly shouldContinue: (cursor: Cursor) => boolean;
}): ReadResult<string> {
  const end = scan({
    state: cursor,
    done: (current) => eof(current) || !shouldContinue(current),
    step: (current) => advanceCursor(current),
  });

  return { value: cursor.text.slice(cursor.position.offset, end.position.offset), cursor: end };
}
