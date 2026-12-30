import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach } from 'vitest';
import { TextDocument } from 'vscode-languageserver-textdocument';
import { analyzeCalls } from '../../src/diagnostics/calls';
import { analyzeFixture } from '../support/analyzeFixture';
import { writeClassApi } from '../support/classApi';
import { createTemporaryDirectories } from '../support/tempDirectories';

const temporaryDirectories = createTemporaryDirectories();

afterEach(() => {
  temporaryDirectories.cleanup();
});

const runCode = '# $1 [code]: body\nrun_code() { eval "$1" }\n';

const counterMemberCalls = 3;

const counter = [
  'z.cls.draw Counter',
  '  z.cls.attr count default=0',
  '  z.cls.attr self default=business',
  '  z.cls.method increment',
  '    "$self.count.get"',
  '    "$self.count.set" 1',
  '  z.cls.method.defined',
  '  z.cls.method twice',
  '    "$self.increment"',
  '  z.cls.method.defined',
  '  z.cls.drew',
  '',
].join('\n');

function fixture(source = counter) {
  const root = temporaryDirectories.create('z-self-diag-');
  writeClassApi(root);

  const document = TextDocument.create(
    pathToFileURL(path.join(root, 'class.zsh')).href,
    'shellscript',
    1,
    runCode + source,
  );
  const { snapshot, diagnostics } = analyzeFixture({ projectRoot: root, documents: [document] });
  const report = diagnostics.files.get(document.uri);

  if (!report) {
    throw new Error('Expected class diagnostics');
  }

  const analysis = analyzeCalls({
    project: { files: snapshot.hydrator.files, targets: snapshot.targets },
    source: {
      file: report.source.file,
      calls: report.source.facts.calls,
      context: diagnostics.context,
    },
  });

  return { snapshot, diagnostics, document, report, analysis };
}

export const SelfFixture = { fixture, counter, counterMemberCalls };
