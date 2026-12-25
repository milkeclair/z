import { describe, expect, test } from 'vitest';
import { TextDocument } from 'vscode-languageserver-textdocument';
import { cursorAt } from '../../../src/connection/ast/cursor';
import { ownerFunction, targetAtName } from '../../../src/connection/ast/functionContext';
import { refreshFunctionSnapshot } from '../../../src/refreshFunctions/main';
import { projectFileFunctions } from '../../../src/refreshFunctions/projectFileFunctions';
import { createZshFileHydration } from '../../../src/zshHydrator';

function cursorFor(source: string) {
  const offset = source.indexOf('¦');
  const document = TextDocument.create(
    'file:///fixture.zsh',
    'shellscript',
    1,
    source.replace('¦', ''),
  );
  const snapshot = refreshFunctionSnapshot({ projectRoot: '', documents: [document] });
  const cursor = cursorAt({ documents: snapshot.documents, document, offset });

  if (!cursor) {
    throw new Error('cursor expected');
  }

  return cursor;
}

describe('targetAtName', () => {
  describe('カーソルが指す関数の定義を選ぶ場合', () => {
    test('文書固有の定義があればプロジェクトの同名定義より優先する', () => {
      const project = createZshFileHydration({
        file: 'project.zsh',
        sourceFile: 'project.zsh',
        content: 'helper() { : }',
      });
      const targets = projectFileFunctions(project);
      const cursor = cursorFor('helper() { : }\nhel¦per');

      expect(targetAtName(targets, cursor)).toBe(cursor.documentTargets?.get('helper')?.[0]);
    });

    test('定義の名前上ではその定義を選ぶ', () => {
      const cursor = cursorFor('hel¦per() { : }');

      expect(targetAtName(new Map(), cursor)).toBe(cursor.documentTargets?.get('helper')?.[0]);
    });
  });
});

describe('ownerFunction', () => {
  describe('カーソルを含む関数を選ぶ場合', () => {
    test('外側ではなく最も内側の関数定義を返す', () => {
      const cursor = cursorFor('outer() { inner() { print va¦lue } }');

      expect(ownerFunction(new Map(), cursor)).toBe(cursor.documentTargets?.get('inner')?.[0]);
    });
  });
});
