import path from 'node:path';

const ExcludedDirectories: readonly string[] = ['.git', 'node_modules'];

/** ディスクの全走査と差分照合は同じ除外ディレクトリを使用する。 */
export const DiskScope = {
  get ignorePatterns(): string[] {
    return ExcludedDirectories.map((directory) => `**/${directory}/**`);
  },
  includes(relativePath: string): boolean {
    return !relativePath.split(path.sep).some((segment) => ExcludedDirectories.includes(segment));
  },
};
