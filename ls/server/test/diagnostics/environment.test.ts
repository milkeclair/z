import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { readShellEnvironment } from '../../src/diagnostics/environment';
import { processTerminated } from '../support/processTerminated';
import { createTemporaryDirectories } from '../support/tempDirectories';

const temporaryDirectories = createTemporaryDirectories();
const groupTimeoutMs = 15_000;
const exitTimeoutMs = 10_000;
const stderrBudgetBytes = 1024;
const stderrOverflowBytes = stderrBudgetBytes * 2;

function createDiagnosticProject() {
  const root = temporaryDirectories.create('z-lsp-env-');
  fs.mkdirSync(path.join(root, 'bin'));
  fs.mkdirSync(path.join(root, 'functions'));
  fs.writeFileSync(path.join(root, 'bin', 'fixture-command'), '#!/bin/sh\nexit 0\n', {
    mode: 0o755,
  });
  fs.writeFileSync(
    path.join(root, 'functions', 'fixture-autoload'),
    `print loaded > ${JSON.stringify(path.join(root, 'autoload-executed'))}\n`,
  );
  const rc = [
    `path=(${JSON.stringify(path.join(root, 'bin'))} $path)`,
    `fpath=(${JSON.stringify(path.join(root, 'functions'))} $fpath)`,
    "alias fixture-alias='print alias'",
    'fixture-function() { : }',
    'autoload -Uz fixture-autoload',
  ].join('\n');
  fs.writeFileSync(path.join(root, '.zshrc'), rc);

  return { root, env: { ...process.env, ZDOTDIR: root } };
}

function processesTerminated(pids: readonly string[]): boolean {
  return pids.every(processTerminated);
}

/** 待機中のZshとその子プロセスを両方追跡する。 */
function createWaitingProject() {
  const root = temporaryDirectories.create('z-lsp-probe-');
  const pidFile = path.join(root, 'pids');
  fs.writeFileSync(
    path.join(root, '.zshrc'),
    `sleep 10 &\nprint -r -- "$$ $!" > ${JSON.stringify(pidFile)}\nwait\n`,
  );

  return { env: { ...process.env, ZDOTDIR: root }, pidFile };
}

function readPids(pidFile: string): readonly string[] {
  return fs.existsSync(pidFile)
    ? fs.readFileSync(pidFile, 'utf8').trim().split(/\s+/).filter(Boolean)
    : [];
}

afterEach(() => {
  temporaryDirectories.cleanup();
});

function exitCode(child: ReturnType<typeof spawn>) {
  return child.exitCode;
}

describe('readShellEnvironment', () => {
  describe('シェルのコマンド情報を取得する場合', () => {
    test('実Zshの外部コマンド・builtin・alias・autoloadと関数を取得する', async () => {
      const project = createDiagnosticProject();
      const environment = await readShellEnvironment({ env: project.env });

      expect(environment.kind).toBe('available');

      if (environment.kind !== 'available') {
        throw new Error(environment.reason);
      }

      expect(environment.symbols.commands.has('fixture-command')).toBe(true);
      expect(environment.symbols.builtins.has('print')).toBe(true);
      expect(environment.symbols.aliases.has('fixture-alias')).toBe(true);
      expect(environment.symbols.functions.has('fixture-function')).toBe(true);
      expect(environment.symbols.functions.has('fixture-autoload')).toBe(true);
      expect(fs.existsSync(path.join(project.root, 'autoload-executed'))).toBe(false);
    });

    test('commandのbuiltin解決に関わる実Zshオプションも保持する', async () => {
      const project = createDiagnosticProject();
      fs.appendFileSync(path.join(project.root, '.zshrc'), '\nsetopt POSIX_BUILTINS\n');
      const result = await readShellEnvironment({ env: project.env });

      expect(result.kind === 'available' && result.commandBuiltins).toBe(true);
    });
  });
});

describe('readShellEnvironment', () => {
  describe('シェルを起動できない場合', () => {
    test('起動失敗は未解決のまま返す', async () => {
      const project = createDiagnosticProject();

      expect(
        await readShellEnvironment({
          env: { ...project.env, PATH: path.join(project.root, 'bin') },
        }),
      ).toEqual({ kind: 'unavailable', reason: 'spawn' });
    });
  });
});

describe('readShellEnvironment', () => {
  describe('起動時間を超過した場合', () => {
    test(
      '時間制限で起動したprocess groupを終了する',
      async () => {
        const { env, pidFile } = createWaitingProject();

        expect(await readShellEnvironment({ env, timeoutMs: 3000 })).toEqual({
          kind: 'unavailable',
          reason: 'timeout',
        });
        const pids = readPids(pidFile);
        expect(pids).toHaveLength(2);
        await expect.poll(processesTerminated.bind(null, pids)).toBe(true);
      },
      groupTimeoutMs,
    );
  });
});

describe('readShellEnvironment', () => {
  describe('呼び出し元のプロセスが終了した場合', () => {
    test(
      '呼び出し元Nodeの終了時にも検査用process groupを停止する',
      async () => {
        const { env, pidFile } = createWaitingProject();
        const modulePath = path.resolve(__dirname, '../../dist/diagnostics/environment.js');
        const source =
          'const {readShellEnvironment}=require(' +
          JSON.stringify(modulePath) +
          '); void readShellEnvironment({timeoutMs:10000}); process.on("message",()=>process.exit(0));';
        const child = spawn(process.execPath, ['-e', source], {
          env,
          stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
        });
        try {
          await expect.poll(readPids.bind(null, pidFile), { timeout: 3000 }).toHaveLength(2);
          const pids = readPids(pidFile);
          expect(pids.some(processTerminated)).toBe(false);
          child.send('exit');

          await expect.poll(exitCode.bind(null, child), { timeout: 3000 }).toBe(0);
          await expect.poll(processesTerminated.bind(null, pids), { timeout: 1500 }).toBe(true);
        } finally {
          if (child.exitCode === null) {
            child.kill('SIGKILL');
          }

          const leader = readPids(pidFile)[0];

          if (leader) {
            try {
              process.kill(-Number(leader), 'SIGKILL');
            } catch {}
          }
        }
      },
      exitTimeoutMs,
    );
  });
});

describe('readShellEnvironment', () => {
  describe('シェルの出力が上限を超えた場合', () => {
    test('標準エラーの起動出力も制限する', async () => {
      const project = createDiagnosticProject();
      fs.writeFileSync(
        path.join(project.root, '.zshrc'),
        `print -ru2 -- ${'x'.repeat(stderrOverflowBytes)}\n`,
      );

      expect(await readShellEnvironment({ env: project.env, maxBytes: stderrBudgetBytes })).toEqual(
        {
          kind: 'unavailable',
          reason: 'output-limit',
        },
      );
    });

    test('過大な起動出力を制限する', async () => {
      const project = createDiagnosticProject();

      expect(await readShellEnvironment({ env: project.env, maxBytes: 8 })).toEqual({
        kind: 'unavailable',
        reason: 'output-limit',
      });
    });
  });
});
