import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { TextDocument } from 'vscode-languageserver-textdocument';
import { refreshFunctionSnapshot } from '../../src/refreshFunctions/main';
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

/** 同じ関数定義とカーソルを使うproviderのテスト用に、一時プロジェクトを用意する。 */
export function createProviderFixture() {
  const directories = createTemporaryDirectories();

  function prepare(source: string, definitions = definition) {
    const root = directories.create('z-provider-');
    const filename = path.join(root, '日本語 name.zsh');
    const definitionUri = pathToFileURL(filename).href;
    fs.writeFileSync(filename, definitions);
    const offset = source.indexOf('¦');

    if (offset < 0) {
      throw new Error('cursor required');
    }

    const document = TextDocument.create(
      pathToFileURL(path.join(root, 'caller.zsh')).href,
      'shellscript',
      1,
      source.replace('¦', ''),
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

  return { prepare, cleanup: directories.cleanup };
}
