import os from 'node:os';
import path from 'node:path';

export type ProjectRoots = {
  readonly projectRoot: string;
  readonly libraryRoot: string;
};

function configuredRoot(zPath: string): string {
  if (!zPath) {
    return '';
  }

  if (zPath === '~') {
    return os.homedir();
  }

  return path.resolve(zPath.startsWith('~/') ? path.join(os.homedir(), zPath.slice(2)) : zPath);
}

/** workspaceが存在する場合だけ、重複しない追加ライブラリのルートを選ぶ。 */
export function resolveProjectRoots(workspaceRoot: string, zPath: string): ProjectRoots {
  const configured = configuredRoot(zPath);

  if (!workspaceRoot) {
    return { projectRoot: configured, libraryRoot: '' };
  }

  if (!configured) {
    return { projectRoot: workspaceRoot, libraryRoot: '' };
  }

  const relative = path.relative(workspaceRoot, configured);
  const outside =
    relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative);

  return { projectRoot: workspaceRoot, libraryRoot: outside ? configured : '' };
}
