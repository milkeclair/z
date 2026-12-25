import fs from 'node:fs';
import { whenAvailable } from './whenAvailable';

/** リンク先が通常ファイルである場合だけ、その状態を取得する。 */
export function statRegularFile(filename: string): fs.Stats | null {
  const stat = whenAvailable(() => fs.statSync(filename));

  return stat?.isFile() ? stat : null;
}
