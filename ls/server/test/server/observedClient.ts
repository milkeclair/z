import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { onTestFinished } from 'vitest';
import { createLspClient, type WorkspaceSupport } from './client';
import { createProjectDirectory } from './projectDirectory';

const FirstEditVersion = 2;
const LastEditVersion = 101;

function burstRecords(records: () => readonly string[]) {
  const latest = `Version ${LastEditVersion}`;

  return {
    latest,
    records,
    latestRecords: () => records().filter((record) => record.includes(latest)),
  };
}

function createObservedClient(root: string) {
  const filename = path.join(root, 'parsed.jsonl');
  const preload = path.join(root, 'observe.cjs');
  fs.writeFileSync(filename, '');
  fs.writeFileSync(
    preload,
    [
      "const fs = require('node:fs');",
      'const hydration = require(' +
        JSON.stringify(path.resolve(__dirname, '../../dist/zshHydrator/fileHydration.js')) +
        ');',
      'const original = hydration.hydrateZshFile;',
      'hydration.hydrateZshFile = input => {',
      '  const result = original(input);',
      '  fs.appendFileSync(' +
        JSON.stringify(filename) +
        ', JSON.stringify({ sourceFile: input.sourceFile, content: input.content }) + "\\n");',
      '  return result;',
      '};',
    ].join('\n'),
  );

  return {
    client: createLspClient({ rejectWatchRegistration: false, preload }),
    parsed: () => fs.readFileSync(filename, 'utf8').split('\n').filter(Boolean),
  };
}

/** 実際に解析された内容を記録するfixture。最初の文書を解析済みにしてから返す。 */
export async function openObservedProject({
  content,
  capabilities,
}: {
  readonly content: string;
  readonly capabilities: WorkspaceSupport;
}) {
  const root = createProjectDirectory();
  const filename = path.join(root, 'definitions.zsh');
  const uri = pathToFileURL(filename).href;
  fs.writeFileSync(filename, content);
  const { client, parsed } = createObservedClient(root);
  onTestFinished(client.close);
  await client.initialize({ projectRoot: root, capabilities });
  await client.documents.open(uri, content);
  await client.documents.completions(uri);

  const caller = pathToFileURL(path.join(root, 'caller.zsh')).href;

  async function editBurst(body: string) {
    const start = parsed().length;
    const versions = Array.from(
      Array.from({ length: LastEditVersion - FirstEditVersion + 1 }).keys(),
      (offset) => FirstEditVersion + offset,
    );
    const records = () => parsed().slice(start);

    for (const version of versions) {
      await client.documents.edit(uri, { content: `# Version ${version}\n${body}`, version });
    }

    return burstRecords(records);
  }

  return { client, parsed, caller, uri, editBurst };
}
