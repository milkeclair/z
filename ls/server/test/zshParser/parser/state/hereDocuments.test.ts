import { describe, expect, test } from 'vitest';
import { Lexer } from '../../../../src/zshParser/lexer';
import { indexHereDocuments } from '../../../../src/zshParser/parser/state/hereDocuments';
import { listItem } from '../../../support/listItem';
import { parseSource } from '../../../support/parseSource';

/** 元の索引を保持したまま、回復後の字句列を指定種類の手前で切る。 */
function recoveredTokens(cutoff: 'hereDocBody' | 'hereDocEnd') {
  const content = 'cat <<EOF\nvalue\nEOF\n';
  const { tokens } = Lexer.tokenize(content);
  const hereDocuments = indexHereDocuments(tokens);
  const limit = tokens.findIndex((token) => token.kind === cutoff);

  if (limit < 0) {
    throw new Error(`missing recovery boundary: ${cutoff}`);
  }

  return hereDocuments(tokens.slice(0, limit), content.indexOf('<<'));
}

describe('indexHereDocuments', () => {
  describe('ヒアドキュメントの字句がある場合', () => {
    test('同じヘッダ上の二つの演算子をそれぞれの本体と終端へ対応付ける', () => {
      const content = 'cat <<ONE <<TWO\nfirst\nONE\nsecond\nTWO\n';
      const { tokens } = Lexer.tokenize(content);
      const hereDocuments = indexHereDocuments(tokens);
      const first = hereDocuments(tokens, content.indexOf('<<ONE'));
      const second = hereDocuments(tokens, content.indexOf('<<TWO'));

      expect(first.body?.value).toBe('first\n');
      expect(first.closing?.value).toBe('ONE\n');
      expect(second.body?.value).toBe('second\n');
      expect(second.closing?.value).toBe('TWO\n');
    });
  });
});

describe('indexHereDocuments', () => {
  describe('途中入力の回復によって字句列が短縮された場合', () => {
    test('現在の字句列に本体がなければ以前の索引から取得しない', () => {
      const found = recoveredTokens('hereDocBody');

      expect(found).toEqual({});
    });

    test('本体だけが残っていれば終端があるものとして扱わない', () => {
      const found = recoveredTokens('hereDocEnd');

      expect(found.body?.value).toBe('value\n');
      expect(found.closing).toBeUndefined();
    });
  });
});

describe('Parser.parse', () => {
  describe('本文の終端と未終端を対応させる場合', () => {
    test('同じ行の複数here-documentを出現順に対応させる', () => {
      const result = parseSource('cat <<A <<-B\none\nA\n\ttwo\n\tB\n', 'test.zsh');
      const redirects = listItem(result.ast.syntax.body.items[0]).simple.syntax.redirects;

      expect(result.diagnostics).toEqual([]);
      expect(redirects).toMatchObject([
        { hereDocument: { raw: 'one\n' } },
        { hereDocument: { raw: '\ttwo\n' } },
      ]);
      expect(redirects[1].hereDocument?.header.stripTabs).toBe(true);
    });

    test('未終端でも本文とlexer診断を保持する', () => {
      const result = parseSource('cat <<EOF\nbody\n', 'test.zsh');

      expect(result.lexerDiagnostics).toMatchObject([{ kind: 'unclosedHereDocument' }]);

      expect(
        listItem(result.ast.syntax.body.items[0]).simple.syntax.redirects[0].hereDocument,
      ).toMatchObject({ raw: 'body\n', close: null });
    });
  });
});
