import { describe, expect, test } from 'vitest';
import { TextDocument } from 'vscode-languageserver-textdocument';
import { sourceAt } from '../../../src/connection/ast/cursorSource';
import { analyzeFixture } from '../../support/analyzeFixture';
import { cursorFixture } from '../../support/cursorFixture';

describe('sourceAt', () => {
  describe('解析済み文書を選択する場合', () => {
    test('文書のversionが変化した場合は古い解析結果を返さない', () => {
      const { documents, document: original, offset } = cursorFixture('¦greet');
      const document = TextDocument.create(
        original.uri,
        original.languageId,
        2,
        original.getText(),
      );

      expect(sourceAt({ documents, document, offset })).toBeNull();
    });

    test('同じversionでも内容が異なれば古い解析結果を返さない', () => {
      const { documents, document: original, offset } = cursorFixture('¦greet');
      const document = TextDocument.create(
        original.uri,
        original.languageId,
        original.version,
        'other',
      );

      expect(sourceAt({ documents, document, offset })).toBeNull();
    });

    test('二重に埋め込まれたコードは最も内側の位置へ対応付ける', () => {
      const content =
        '# $code [code]: commands\nrun_code() { : }\nrun_code code=\'run_code code="greet"\'\n';
      const document = TextDocument.create('file:///fixture.zsh', 'shellscript', 1, content);
      const { snapshot, diagnostics: diagnostic } = analyzeFixture({
        projectRoot: '',
        documents: [document],
      });
      const programs = diagnostic.files.get(document.uri)?.codePrograms;

      const offset = content.indexOf('greet') + 2;

      const source = sourceAt({ documents: snapshot.documents, document, offset, programs });

      expect(source).toMatchObject({ content: 'greet', offset: 2, program: { depth: 2 } });
      expect(source?.file).toBe(source?.program?.document.parsed);
    });
  });
});
