import { describe, expect, test } from 'vitest';
import { Lexer } from '../../../../src/zshParser/lexer';
import {
  createHereDocumentIndex,
  readHereDocumentTokens,
} from '../../../../src/zshParser/parser/state/hereDocuments';

describe('createHereDocumentIndex', () => {
  describe('ヒアドキュメントの字句がある場合', () => {
    test('同じヘッダ上の二つの演算子をそれぞれの本体と終端へ対応付ける', () => {
      const content = 'cat <<ONE <<TWO\nfirst\nONE\nsecond\nTWO\n';
      const { tokens } = Lexer.tokenize(content);
      const hereDocuments = createHereDocumentIndex(tokens);
      const first = readHereDocumentTokens({ tokens, hereDocuments }, content.indexOf('<<ONE'));
      const second = readHereDocumentTokens({ tokens, hereDocuments }, content.indexOf('<<TWO'));

      expect(first.body?.value).toBe('first\n');
      expect(first.closing?.value).toBe('ONE\n');
      expect(second.body?.value).toBe('second\n');
      expect(second.closing?.value).toBe('TWO\n');
    });
  });
});

describe('readHereDocumentTokens', () => {
  describe('途中入力の回復によって字句列が短縮された場合', () => {
    test('現在の字句列に本体がなければ以前の索引から取得しない', () => {
      const content = 'cat <<EOF\nvalue\nEOF\n';
      const { tokens } = Lexer.tokenize(content);
      const hereDocuments = createHereDocumentIndex(tokens);
      const body = tokens.findIndex((token) => token.kind === 'hereDocBody');

      const found = readHereDocumentTokens(
        { tokens: tokens.slice(0, body), hereDocuments },
        content.indexOf('<<'),
      );

      expect(found).toEqual({});
    });

    test('本体だけが残っていれば終端があるものとして扱わない', () => {
      const content = 'cat <<EOF\nvalue\nEOF\n';
      const { tokens } = Lexer.tokenize(content);
      const hereDocuments = createHereDocumentIndex(tokens);
      const closing = tokens.findIndex((token) => token.kind === 'hereDocEnd');

      const found = readHereDocumentTokens(
        { tokens: tokens.slice(0, closing), hereDocuments },
        content.indexOf('<<'),
      );

      expect(found.body?.value).toBe('value\n');
      expect(found.closing).toBeUndefined();
    });
  });
});
