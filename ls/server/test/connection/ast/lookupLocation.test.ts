import { pathToFileURL } from 'node:url';
import { describe, expect, test } from 'vitest';
import { TextDocument } from 'vscode-languageserver-textdocument';
import { cursorAt } from '../../../src/connection/ast/cursor';
import { lookupLocation } from '../../../src/connection/ast/lookupLocation';
import { refreshDiagnosticSnapshot } from '../../../src/diagnosticSnapshot/snapshot';
import { emptyShellEnvironment } from '../../../src/diagnostics/shellEnvironment';
import { refreshFunctionSnapshot } from '../../../src/refreshFunctions/main';

describe('lookupLocation', () => {
  describe('カーソルから関数検索の情報を得る場合', () => {
    test('埋め込みコードの座標とスコープを文書固有の定義と分けて保持する', () => {
      const content = "# $code [code]: commands\nrun_code() { : }\nrun_code code='greet'\n";
      const document = TextDocument.create('file:///fixture.zsh', 'shellscript', 1, content);
      const snapshot = refreshFunctionSnapshot({ projectRoot: '', documents: [document] });
      const diagnostic = refreshDiagnosticSnapshot({
        snapshot,
        environment: emptyShellEnvironment(),
      });
      const programs = diagnostic.files.get(document.uri)?.codePrograms;

      const cursor = cursorAt({
        documents: snapshot.documents,
        document,
        offset: content.indexOf('greet') + 2,
        programs,
      });

      if (!cursor) {
        throw new Error('cursor expected');
      }

      const location = lookupLocation(cursor);

      expect(location.offset).toBe(2);
      expect(location.uri).toBe(pathToFileURL(cursor.file.sourceFile).href);
      expect(location.scope).toBe(cursor.program?.scope);
      expect(location.documentTargets).toBe(cursor.documentTargets);
    });
  });
});
