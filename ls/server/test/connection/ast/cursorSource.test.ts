import { describe, expect, test } from 'vitest';
import { TextDocument } from 'vscode-languageserver-textdocument';
import { sourceAt } from '../../../src/connection/ast/cursorSource';
import { refreshDiagnosticSnapshot } from '../../../src/diagnosticSnapshot/snapshot';
import { emptyShellEnvironment } from '../../../src/diagnostics/shellEnvironment';
import { refreshFunctionSnapshot } from '../../../src/refreshFunctions/main';

describe('sourceAt', () => {
  describe('解析済み文書を選択する場合', () => {
    test('文書のversionが変化した場合は古い解析結果を返さない', () => {
      const original = TextDocument.create('file:///fixture.zsh', 'shellscript', 1, 'greet');
      const snapshot = refreshFunctionSnapshot({ projectRoot: '', documents: [original] });
      const document = TextDocument.create(
        original.uri,
        original.languageId,
        2,
        original.getText(),
      );

      expect(sourceAt({ documents: snapshot.documents, document, offset: 0 })).toBeNull();
    });

    test('同じversionでも内容が異なれば古い解析結果を返さない', () => {
      const original = TextDocument.create('file:///fixture.zsh', 'shellscript', 1, 'greet');
      const snapshot = refreshFunctionSnapshot({ projectRoot: '', documents: [original] });
      const document = TextDocument.create(
        original.uri,
        original.languageId,
        original.version,
        'other',
      );

      expect(sourceAt({ documents: snapshot.documents, document, offset: 0 })).toBeNull();
    });

    test('二重に埋め込まれたコードは最も内側の位置へ対応付ける', () => {
      const content =
        '# $code [code]: commands\nrun_code() { : }\nrun_code code=\'run_code code="greet"\'\n';
      const document = TextDocument.create('file:///fixture.zsh', 'shellscript', 1, content);
      const snapshot = refreshFunctionSnapshot({ projectRoot: '', documents: [document] });
      const diagnostic = refreshDiagnosticSnapshot({
        snapshot,
        environment: emptyShellEnvironment(),
      });
      const programs = diagnostic.files.get(document.uri)?.codePrograms;

      const offset = content.indexOf('greet') + 2;

      const source = sourceAt({ documents: snapshot.documents, document, offset, programs });

      expect(source).toMatchObject({ content: 'greet', offset: 2, program: { depth: 2 } });
      expect(source?.file).toBe(source?.program?.document.parsed);
    });
  });
});
