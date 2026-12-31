import type { Cursor, ReadResult } from '../../cursor';

import { scan } from '../../scan';

/** 位置だけを進め、読み終えた区間の原文を一度だけ取得する。 */
export function readTextWhile({
  cursor,
  shouldContinue,
}: {
  readonly cursor: Cursor;
  readonly shouldContinue: (character: string) => boolean;
}): ReadResult<string> {
  const end = scan({
    initial: cursor,
    isComplete: (current) => current.character === '' || !shouldContinue(current.character),
    advance: (current) => current.advance(),
  });

  return { value: cursor.text.slice(cursor.position.offset, end.position.offset), cursor: end };
}
