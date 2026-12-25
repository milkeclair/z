import { type ChildProcess, spawn } from 'node:child_process';
import { createIoState } from '../util/ioState';
import { ShellEnvironmentProtocol } from './environmentProtocol';
import { type ProbeStream, probeOutput } from './probeOutput';
import type { ShellEnvironment } from './shellEnvironment';

const DEFAULT_TIMEOUT_MS = 3000;
const BYTES_PER_MIB = 1_048_576;
const DEFAULT_MAX_BYTES = 2 * BYTES_PER_MIB;

/** シェルが起動した子プロセスも含めて、検査専用のプロセスグループを終了する。 */
function stopProcessGroup(child: ChildProcess): void {
  if (!child.pid) {
    return;
  }

  try {
    if (process.platform === 'win32') {
      child.kill('SIGKILL');
    } else {
      process.kill(-child.pid, 'SIGKILL');
    }
  } catch {
    child.kill('SIGKILL');
  }
}

export function readShellEnvironment({
  env = process.env,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  maxBytes = DEFAULT_MAX_BYTES,
}: {
  readonly env?: NodeJS.ProcessEnv;
  readonly timeoutMs?: number;
  readonly maxBytes?: number;
} = {}): Promise<ShellEnvironment> {
  return new Promise((resolve) => {
    const child = spawn('zsh', ['-ic', ShellEnvironmentProtocol.query], {
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
      detached: process.platform !== 'win32',
    });
    const settled = createIoState(false);
    const output = probeOutput(maxBytes);
    const stop = () => stopProcessGroup(child);

    function finish(result: ShellEnvironment): void {
      if (settled.read()) {
        return;
      }

      settled.replace(true);
      clearTimeout(timer);
      process.removeListener('exit', stop);
      stop();
      resolve(result);
    }

    function receive(stream: ProbeStream, buffer: Buffer): void {
      if (!settled.read() && !output.append(stream, buffer)) {
        finish({ kind: 'unavailable', reason: 'output-limit' });
      }
    }

    function closed(code: number | null): void {
      if (settled.read()) {
        return;
      }

      finish(
        code === 0
          ? ShellEnvironmentProtocol.parse(output.text())
          : { kind: 'unavailable', reason: 'invalid-output' },
      );
    }

    process.once('exit', stop);
    const timer = setTimeout(() => finish({ kind: 'unavailable', reason: 'timeout' }), timeoutMs);
    child.stdout.on('data', (buffer: Buffer) => receive('stdout', buffer));
    child.stderr.on('data', (buffer: Buffer) => receive('stderr', buffer));
    child.on('error', () => finish({ kind: 'unavailable', reason: 'spawn' }));
    child.on('close', closed);
  });
}
