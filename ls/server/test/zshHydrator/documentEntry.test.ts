import { describe, expect, test } from 'vitest';
import { TextDocument } from 'vscode-languageserver-textdocument';
import { hydrateOpenDocument } from '../../src/zshHydrator/documentEntry';

describe('hydrateOpenDocument', () => {
  describe('文書の以前の解析を再利用する場合', () => {
    test('同じ版で内容が更新された文書は新しい解析を返す', () => {
      const relativePath = 'sample.zsh';
      const absolutePath = '/sample.zsh';
      const document = TextDocument.create('file:///sample.zsh', 'shellscript', 1, 'first() { : }');
      const previous = hydrateOpenDocument({
        cached: undefined,
        input: { document, relativePath, absolutePath },
        options: {},
      });
      const edited = TextDocument.create('file:///sample.zsh', 'shellscript', 1, 'second() { : }');

      const next = hydrateOpenDocument({
        cached: previous,
        input: { document: edited, relativePath, absolutePath },
        options: {},
      });

      expect(next).not.toBe(previous);
      expect(next.indexes.definitions[0].syntax.header.names[0].raw).toBe('second');
      expect(previous.indexes.definitions[0].syntax.header.names[0].raw).toBe('first');
    });
  });
});
