import { spawn } from 'node:child_process';
import path from 'node:path';
import { expect } from 'vitest';
import {
  createProtocolConnection,
  ExitNotification,
  RegistrationRequest,
  ShutdownRequest,
} from 'vscode-languageserver/node';
import { createProjectDirectory } from './projectDirectory';
import { LspTimeout } from './timeouts';

export type LspClientOptions = {
  env?: NodeJS.ProcessEnv;
  rejectWatchRegistration?: boolean;
  preload?: string;
};

export function startClient({ env, rejectWatchRegistration = false, preload }: LspClientOptions) {
  const child = spawn(
    process.execPath,
    [
      ...(preload ? ['--require', preload] : []),
      path.resolve(__dirname, '../../dist/server.js'),
      '--stdio',
    ],
    {
      stdio: 'pipe',
      // 開発者の.zshrcにある関数が補完候補に含まれると、テスト結果が環境ごとに変わる。
      env: env ?? { ...process.env, ZDOTDIR: createProjectDirectory() },
    },
  );
  const trace: {
    stderr: string;
    registrations: string[];
    refreshRequests: string[];
  } = { stderr: '', registrations: [], refreshRequests: [] };
  child.stderr.on('data', (chunk: Buffer) => {
    trace.stderr += chunk.toString();
  });
  const exited = new Promise<number | null>((resolve) => {
    child.once('exit', (code) => resolve(code));
  });
  const connection = createProtocolConnection(child.stdout, child.stdin);
  connection.onRequest(RegistrationRequest.type, (params) => {
    for (const registration of params.registrations) {
      trace.registrations.push(registration.method);
    }

    if (rejectWatchRegistration) {
      throw new Error('watch registration rejected by client');
    }
  });
  connection.onRequest('workspace/diagnostic/refresh', () => {
    trace.refreshRequests.push('refresh');
  });
  connection.listen();

  async function close() {
    try {
      if (child.exitCode === null) {
        await LspTimeout.request(connection.sendRequest(ShutdownRequest.type));
        await connection.sendNotification(ExitNotification.type);
      }

      const code = await LspTimeout.request(exited);
      const stderr = trace.stderr;

      expect(code, stderr).toBe(0);
      expect(stderr).toBe('');
    } finally {
      connection.dispose();

      if (child.exitCode === null) {
        child.kill('SIGKILL');
      }

      await LspTimeout.request(exited);
    }
  }

  return { connection, trace, close };
}
