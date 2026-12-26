import path from 'node:path';

/** 文書からの入力と差分更新の通知を、同じプロジェクト内のZshパスに限定する。 */
export function relativeProjectPath(projectRoot: string, filename: string): string | null {
  const relative = path.relative(projectRoot, path.resolve(projectRoot, filename));

  return relative &&
    relative !== '..' &&
    !relative.startsWith(`..${path.sep}`) &&
    !path.isAbsolute(relative) &&
    relative.endsWith('.zsh')
    ? relative
    : null;
}
