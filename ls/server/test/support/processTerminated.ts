import { spawnSync } from 'node:child_process';

/** 終了済みまたはゾンビ化したプロセスをPOSIXのpsで確認する。 */
export function processTerminated(pid: string): boolean {
  const result = spawnSync('ps', ['-o', 'stat=', '-p', pid], { encoding: 'utf8' });

  if (result.error) {
    throw result.error;
  }

  if (result.status === 1 && !result.stdout.trim() && !result.stderr.trim()) {
    return true;
  }

  if (result.status !== 0) {
    throw new Error(result.stderr || 'process status unavailable');
  }

  return result.stdout.trim().startsWith('Z');
}
