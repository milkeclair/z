import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterAll, afterEach, beforeAll, expect } from 'vitest';
import { TextDocument } from 'vscode-languageserver-textdocument';
import { validateTextDocument } from '../../src/diagnosticSnapshot/document';
import { analyzeFixture } from '../support/analyzeFixture';
import { writeClassApi } from '../support/classApi';
import { createDiagnosticFixture } from '../support/diagnosticFixture';
import { createTemporaryDirectories } from '../support/tempDirectories';

const directories = createTemporaryDirectories();
const shell = createDiagnosticFixture({ zshrc: '' });
beforeAll(async () => {
  expect((await shell.initialize()).kind).toBe('available');
});
afterAll(shell.closeShell);
afterEach(directories.cleanup);

function fixture(content: string, definitions: string) {
  const root = directories.create('z-class-diag-');
  writeClassApi(root);

  const definitionUri = pathToFileURL(path.join(root, 'definition.zsh')).href;
  fs.writeFileSync(path.join(root, 'definition.zsh'), definitions);

  const document = TextDocument.create(
    pathToFileURL(path.join(root, 'caller.zsh')).href,
    'shellscript',
    1,
    content,
  );
  const { snapshot, diagnostics } = analyzeFixture({
    projectRoot: root,
    documents: [document],
    environment: shell.environment(),
  });

  return {
    snapshot,
    diagnostics,
    document,
    definitionUri,
    items: validateTextDocument({ diagnostics, textDocument: document }),
  };
}

const ownershipApi = 'z.cls.owner.move() { :; }\n';

const counterClass = [
  'z.cls.draw Counter',
  '  z.cls.attr count default=0',
  '  z.cls.method increment',
  '    (( ++count ))',
  '  z.cls.method.defined',
  '  z.cls.drew',
  '',
].join('\n');

export const ClassFixture = { fixture, counterClass, ownershipApi };
