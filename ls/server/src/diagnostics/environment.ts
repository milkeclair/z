import { spawn } from 'node:child_process';
import { createIoState } from '../util/ioState';
import { ShellEnvironmentProtocol } from './environmentProtocol';
import type { ShellEnvironment } from './shellEnvironment';

type ProbeState = {
  readonly bytes: number;
  readonly settled: boolean;
  readonly output: readonly Buffer[];
};

export function readShellEnvironment({
  env = process.env,
  timeout = 3000,
  maxBytes = 2 * 1024 * 1024,
}: {
  readonly env?: NodeJS.ProcessEnv;
  readonly timeout?: number;
  readonly maxBytes?: number;
} = {}): Promise<ShellEnvironment> {
  return new Promise((resolve) => {
    const child = spawn('zsh', ['-ic', ShellEnvironmentProtocol.query], {
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
      detached: process.platform !== 'win32',
    });
    const state = createIoState<ProbeState>({ bytes: 0, settled: false, output: [] });

    function stop(): void {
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

    function finish(result: ShellEnvironment): void {
      if (state.read().settled) {
        return;
      }

      state.update((previous) => ({ ...previous, settled: true }));
      clearTimeout(timer);
      process.removeListener('exit', stop);
      stop();
      resolve(result);
    }

    function receive(buffer: Buffer, keep: boolean): void {
      state.update((previous) => ({ ...previous, bytes: previous.bytes + buffer.length }));
      const current = state.read();

      if (current.bytes > maxBytes) {
        finish({ kind: 'unavailable', reason: 'output-limit' });
      } else if (keep && !current.settled) {
        state.update((previous) => ({ ...previous, output: [...previous.output, buffer] }));
      }
    }
    process.once('exit', stop);
    const timer = setTimeout(() => finish({ kind: 'unavailable', reason: 'timeout' }), timeout);
    child.stdout.on('data', (buffer: Buffer) => receive(buffer, true));
    child.stderr.on('data', (buffer: Buffer) => receive(buffer, false));
    child.on('error', () => finish({ kind: 'unavailable', reason: 'spawn' }));
    child.on('close', (code) =>
      finish(
        code === 0
          ? ShellEnvironmentProtocol.parse(Buffer.concat(state.read().output).toString('utf8'))
          : { kind: 'unavailable', reason: 'invalid-output' },
      ),
    );
  });
}
