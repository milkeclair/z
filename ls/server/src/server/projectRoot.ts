import os from 'node:os';
import path from 'node:path';

export function resolveProjectRoot(workspaceRoot: string, fallback: string): string {
  if (workspaceRoot) {
    return workspaceRoot;
  }

  if (!fallback) {
    return '';
  }

  if (fallback === '~') {
    return os.homedir();
  }

  return path.resolve(
    fallback.startsWith('~/') ? path.join(os.homedir(), fallback.slice(2)) : fallback,
  );
}
