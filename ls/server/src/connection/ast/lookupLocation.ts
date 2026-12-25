import type { LookupLocation } from '../../functionResolution/scope';
import type { Cursor } from './cursor';

/** 埋込みコードのスコープと元文書に固有の定義を、関数検索の位置情報にする。 */
export function lookupLocation(
  cursor: Pick<Cursor, 'file' | 'offset' | 'program' | 'documentTargets'>,
): LookupLocation {
  return {
    sourceFile: cursor.file.sourceFile,
    offset: cursor.offset,
    scope: cursor.program?.scope,
    documentTargets: cursor.documentTargets,
  };
}
