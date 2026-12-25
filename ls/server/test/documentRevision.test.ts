import { describe, expect, test } from 'vitest';
import { sameDocumentRevision } from '../src/documentRevision';

describe('sameDocumentRevision', () => {
  describe('文書の版と内容を照合する場合', () => {
    test('版と内容の両方が同じなら一致する', () => {
      const left = { version: 1, content: 'print old' };
      const right = { version: 1, content: 'print old' };

      expect(sameDocumentRevision(left, right)).toBe(true);
    });

    test('同じ版で内容が異なる文書を一致としない', () => {
      const left = { version: 1, content: 'print old' };
      const right = { version: 1, content: 'print new' };

      expect(sameDocumentRevision(left, right)).toBe(false);
    });

    test('同じ内容で版が異なる文書を一致としない', () => {
      const left = { version: 1, content: 'print old' };
      const right = { version: 2, content: 'print old' };

      expect(sameDocumentRevision(left, right)).toBe(false);
    });
  });
});
