import { describe, expect, test } from 'vitest';
import { TextDocument } from 'vscode-languageserver-textdocument';
import { DocumentRevision } from '../../src/util/documentRevision';

describe('DocumentRevision', () => {
  describe('開いている文書の版と内容を取得する場合', () => {
    test('現在の版と内容の両方を保持する', () => {
      const document = TextDocument.create('file:///sample.zsh', 'shellscript', 1, 'print old');

      expect(DocumentRevision.capture(document)).toEqual({ version: 1, content: 'print old' });
    });
  });

  describe('文書の版と内容を照合する場合', () => {
    test('版と内容の両方が同じなら一致する', () => {
      const left = { version: 1, content: 'print old' };
      const right = { version: 1, content: 'print old' };

      expect(DocumentRevision.same(left, right)).toBe(true);
    });

    test('同じ版で内容が異なる文書を一致としない', () => {
      const left = { version: 1, content: 'print old' };
      const right = { version: 1, content: 'print new' };

      expect(DocumentRevision.same(left, right)).toBe(false);
    });

    test('同じ内容で版が異なる文書を一致としない', () => {
      const left = { version: 1, content: 'print old' };
      const right = { version: 2, content: 'print old' };

      expect(DocumentRevision.same(left, right)).toBe(false);
    });
  });
});
