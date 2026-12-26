import fs from 'node:fs';
import { globSync } from 'glob';
import { DiskScope } from './diskScope';
import { whenAvailable } from './whenAvailable';

/** 選択されたルートはたどるが、その配下のディレクトリリンクは探索しない。 */
export function discoverDiskFiles(projectRoot: string): readonly string[] {
  const cwd = whenAvailable(() => fs.realpathSync.native(projectRoot));

  if (cwd === null) {
    return [];
  }

  // 相対パスだけを返し、文書・ASTのパスは呼び出し側のprojectRootを基準にする。
  return globSync('**/*.zsh', {
    cwd,
    nodir: true,
    dot: true,
    // 拡張子と除外名はファイルシステムの照合ではなく、差分更新と同じ文字列規則で判定する。
    nocase: false,
    ignore: DiskScope.ignorePatterns,
  }).toSorted();
}
