import { describe, expect, test } from 'vitest';
import { Lexer } from '../../../../src/zshParser/lexer';
import { indexHereDocuments } from '../../../../src/zshParser/parser/state/hereDocuments';
import { astContractViolations } from '../contractViolations';
import { parse, requireSimpleCommand } from '../helper';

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
  describe('複数のヒアドキュメントを対応付ける場合', () => {
    test('置換の内外で別々のheredocキューを保持する', () => {
      const source = 'cat <<OUT $(cat <<IN\ninner\nIN\n)\nouter\nOUT\n';
      const parsed = parse(source);

      expect(parsed.diagnostics).toEqual([]);
      expect(astContractViolations({ ast: parsed.ast, tokens: parsed.tokens, source })).toEqual([]);
      const outer = requireSimpleCommand(parsed.ast.syntax.body.items[0]);

      expect(outer.syntax.redirects[0].hereDocument?.raw).toBe('outer\n');
      expect(outer.syntax.arguments[0].parts).toMatchObject([
        {
          kind: 'commandSubstitution',
          body: {
            items: [
              {
                sublist: {
                  first: {
                    first: { syntax: { redirects: [{ hereDocument: { raw: 'inner\n' } }] } },
                  },
                },
              },
            ],
          },
        },
      ]);
    });

    test('外側のheredocは置換内の改行で始めない', () => {
      const source = 'cat <<EOF $(printf x\n)\nbody\nEOF\n';
      const parsed = parse(source);

      expect(parsed.diagnostics).toEqual([]);
      expect(requireSimpleCommand(parsed.ast.syntax.body.items[0]).syntax.arguments[0].raw).toBe(
        '$(printf x\n)',
      );
      expect(
        requireSimpleCommand(parsed.ast.syntax.body.items[0]).syntax.redirects[0].hereDocument?.raw,
      ).toBe('body\n');
      expect(astContractViolations({ ast: parsed.ast, tokens: parsed.tokens, source })).toEqual([]);
    });

    test('条件の置換内のheredocが外側の字句状態を変えない', () => {
      const source = '[[ $(cat <<EOF\n(( literal\nEOF\n) == x ]]\necho ok # trailing\n';
      const parsed = parse(source);

      expect(parsed.diagnostics).toEqual([]);
      expect(parsed.ast.comments).toMatchObject([{ text: '# trailing' }]);
      expect(requireSimpleCommand(parsed.ast.syntax.body.items[1]).syntax.arguments).toMatchObject([
        { raw: 'ok' },
      ]);
    });
  });
});

describe('Parser.parse', () => {
  describe('本文の終端と未終端を対応させる場合', () => {
    test('同じ行の複数here-documentを出現順に対応させる', () => {
      const result = parse('cat <<A <<-B\none\nA\n\ttwo\n\tB\n');
      const redirects = requireSimpleCommand(result.ast.syntax.body.items[0]).syntax.redirects;

      expect(result.diagnostics).toEqual([]);
      expect(redirects).toMatchObject([
        { hereDocument: { raw: 'one\n' } },
        { hereDocument: { raw: '\ttwo\n' } },
      ]);
      expect(redirects[1].hereDocument?.header.stripTabs).toBe(true);
    });

    test('未終端でも本文とlexer診断を保持する', () => {
      const result = parse('cat <<EOF\nbody\n');

      expect(result.lexerDiagnostics).toMatchObject([{ kind: 'unclosedHereDocument' }]);

      expect(
        requireSimpleCommand(result.ast.syntax.body.items[0]).syntax.redirects[0].hereDocument,
      ).toMatchObject({ raw: 'body\n', close: null });
    });
  });
});
