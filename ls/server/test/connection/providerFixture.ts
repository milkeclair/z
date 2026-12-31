import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, vi } from 'vitest';
import { refreshFunctionSnapshot } from '../../src/refreshFunctions/main';
import { markedDocument } from '../support/markedDocument';
import { createTemporaryDirectories } from '../support/tempDirectories';

const definition = [
  '# Greeting',
  '# $1: first',
  '# $2?: second',
  '# $@: tail',
  '# $one: option one',
  '# $two?: option two',
  '  function greet { : }',
  '',
].join('\n');

function greetSignature(parameter: '$1' | '$2' | 'two=') {
  const parameters = [
    { label: '$1', documentation: { kind: 'markdown', value: 'first' } },
    { label: '$2', documentation: { kind: 'markdown', value: 'second' } },
    { label: '$@', documentation: { kind: 'markdown', value: 'tail' } },
    { label: 'two=', documentation: { kind: 'markdown', value: 'option two' } },
    { label: 'one=', documentation: { kind: 'markdown', value: 'option one' } },
  ];
  const index = parameters.findIndex(({ label }) => label === parameter);

  return {
    activeSignature: 0,
    activeParameter: index,
    signatures: [
      {
        activeParameter: index,
        label: 'greet $1 [$2] $@ [two=] one=',
        documentation: { kind: 'markdown', value: 'Greeting' },
        parameters,
      },
    ],
  };
}

/** 同じ関数定義とカーソルを使うproviderのテスト用に、一時プロジェクトを用意する。 */
export function createProviderFixture() {
  const directories = createTemporaryDirectories();

  function prepare(source: string, definitions = definition) {
    const root = directories.create('z-provider-');
    const filename = path.join(root, '日本語 name.zsh');
    const definitionUri = pathToFileURL(filename).href;
    fs.writeFileSync(filename, definitions);
    const { document, offset } = markedDocument(
      source,
      pathToFileURL(path.join(root, 'caller.zsh')).href,
    );
    const snapshot = refreshFunctionSnapshot({ projectRoot: root, documents: [document] });
    const documents = new Map([[document.uri, document]]);
    const params = { textDocument: { uri: document.uri }, position: document.positionAt(offset) };

    return {
      request: { snapshot, documents, params, showPrivateFunctions: true },
      document,
      definitionUri,
    };
  }

  afterEach(() => {
    vi.restoreAllMocks();
    directories.cleanup();
  });

  return { prepare, greetSignature };
}
