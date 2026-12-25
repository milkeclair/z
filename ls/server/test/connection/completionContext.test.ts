import { describe, expect, test } from 'vitest';
import { TextDocument } from 'vscode-languageserver-textdocument';
import { cursorAt } from '../../src/connection/ast/cursor';
import { completionAtCursor } from '../../src/connection/completionContext';
import { refreshFunctionSnapshot } from '../../src/refreshFunctions/main';

function context(marked: string) {
  const offset = marked.indexOf('¦');
  const document = TextDocument.create(
    'file:///sample.zsh',
    'shellscript',
    1,
    marked.replace('¦', ''),
  );
  const snapshot = refreshFunctionSnapshot({ projectRoot: '', documents: [document] });
  const cursor = cursorAt({ documents: snapshot.documents, document, offset });

  if (!cursor) {
    throw new Error('cursor required');
  }

  return completionAtCursor(cursor, document.positionAt(offset));
}

describe('completionAtCursor', () => {
  describe('コマンド名の補完が可能か判断する場合', () => {
    test('静的なコマンド名の途中では接頭辞を返す', () => {
      expect(context('gre¦et')).toMatchObject({ prefix: 'gre' });
    });

    test('通常引数やcommand修飾子を用いた呼び出しでは補完しない', () => {
      expect(context('print gre¦et')).toBeNull();
      expect(context('command gre¦et')).toBeNull();
    });

    test('パイプの後ろでは新しいコマンド名の補完を可能にする', () => {
      expect(context('print value | ¦')).toMatchObject({ prefix: '' });
    });
  });
});
