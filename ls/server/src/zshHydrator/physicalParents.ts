import fs from 'node:fs';
import path from 'node:path';
import { unavailableFile } from './unavailableFile';

/** 全走査と同様に、プロジェクト内のリンクされたディレクトリは探索しない。 */
export function hasPhysicalParents(projectRoot: string, relativePath: string): boolean {
  const parents = relativePath.split(path.sep).slice(0, -1);

  return parents.every((_segment, index) => {
    const directory = path.join(projectRoot, ...parents.slice(0, index + 1));

    try {
      return fs.lstatSync(directory).isDirectory();
    } catch (error) {
      if (unavailableFile(error)) {
        return false;
      }

      throw error;
    }
  });
}
