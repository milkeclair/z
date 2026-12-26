import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/** テストが作った一時ディレクトリだけを、I/O資源として登録して後始末する。 */
export function createTemporaryDirectories() {
  const directories: string[] = [];
  const track = (directory: string): void => {
    directories.push(directory);
  };

  return {
    track,
    create(prefix: string): string {
      const directory = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
      track(directory);

      return directory;
    },
    cleanup(): void {
      const pending = directories.splice(0);

      for (const directory of pending) {
        fs.rmSync(directory, { recursive: true, force: true });
      }
    },
  };
}
