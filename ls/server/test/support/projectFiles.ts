import fs from 'node:fs';
import path from 'node:path';
import { afterEach, vi } from 'vitest';
import { createTemporaryDirectories } from './tempDirectories';

type Contents = Readonly<Record<string, string>>;

/** ファイル監視のテストでも、読み取りを差し替えたまま一時プロジェクトを削除しない。 */
export function projectFiles(prefix: string) {
  const temporary = createTemporaryDirectories();

  afterEach(() => {
    vi.restoreAllMocks();
    temporary.cleanup();
  });

  function write(root: string, files: Contents): void {
    for (const [file, content] of Object.entries(files)) {
      const filename = path.join(root, file);
      fs.mkdirSync(path.dirname(filename), { recursive: true });
      fs.writeFileSync(filename, content);
    }
  }

  function create(files: Contents = {}) {
    const root = temporary.create(prefix);
    write(root, files);

    return root;
  }

  return { create, write };
}
