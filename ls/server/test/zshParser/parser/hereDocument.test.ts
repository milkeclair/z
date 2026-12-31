import { describe, expect, test } from 'vitest';
import { createQueryContext } from '../../../src/zshParser/astTraversal/query';
import { reconstructedSource } from '../../support/reconstructedSource';
import { astContractViolations } from './contractViolations';
import { parse, requireSimpleCommand } from './helper';

/** ヒアドキュメント本文が親の構文範囲に含まれ、本文の位置から参照できる。 */
function expectBodyLocation(header: string, bodyOffset: number): void {
  const source = `${header} <<EOF\nbody\nEOF\n`;
  const parsed = parse(source);

  expect(parsed.diagnostics).toEqual([]);
  expect(astContractViolations({ ast: parsed.ast, tokens: parsed.tokens, source })).toEqual([]);
  expect(createQueryContext(parsed.ast).locate(source.indexOf('body') + bodyOffset)).toMatchObject({
    kind: 'syntax',
    node: { kind: 'hereDocument', raw: 'body\n' },
  });
}

describe('Parser.parse', () => {
  describe('複合構文の範囲と位置を保持する場合', () => {
    test('always節の後の本文まで親の範囲に含める', () => {
      const header = '{ : } always { : }';

      expectBodyLocation(header, 0);
    });

    test('関数本体コマンドの後の本文まで親の範囲に含める', () => {
      const header = 'helper() cat';

      expectBodyLocation(header, 0);
    });
  });
});

describe('Parser.parse', () => {
  describe('各複合コマンドの位置検索を行う場合', () => {
    test('関数定義の後の本文まで範囲と位置検索を保つ', () => {
      const header = 'helper() { : }';

      expectBodyLocation(header, 1);
    });

    test('グループの後の本文まで範囲と位置検索を保つ', () => {
      const header = '{ : }';

      expectBodyLocation(header, 1);
    });

    test('サブシェルの後の本文まで範囲と位置検索を保つ', () => {
      const header = '( : )';

      expectBodyLocation(header, 1);
    });

    test('ifの後の本文まで範囲と位置検索を保つ', () => {
      const header = 'if true; then :; fi';

      expectBodyLocation(header, 1);
    });

    test('条件式の後の本文まで範囲と位置検索を保つ', () => {
      const header = '[[ -n x ]]';

      expectBodyLocation(header, 1);
    });

    test('repeatの後の本文まで範囲と位置検索を保つ', () => {
      const header = 'repeat 2 print x';

      expectBodyLocation(header, 1);
    });
  });
});

describe('Parser.parse', () => {
  describe('本文を実行構文から分離する場合', () => {
    test('置換内のhere-documentの括弧を置換の終端にしない', () => {
      const result = parse('echo "$(cat <<EOF\n) literal\nEOF\n)"');

      expect(result.diagnostics).toEqual([]);
      const argument = requireSimpleCommand(result.ast.syntax.body.items[0]).syntax.arguments[0];

      expect(argument.raw).toBe('"$(cat <<EOF\n) literal\nEOF\n)"');
      expect(argument.parts).toMatchObject([
        { kind: 'stringLiteral', value: '"' },
        {
          kind: 'commandSubstitution',
          raw: '$(cat <<EOF\n) literal\nEOF\n)',
          body: {
            items: [
              {
                sublist: {
                  first: {
                    first: { syntax: { redirects: [{ hereDocument: { raw: ') literal\n' } }] } },
                  },
                },
              },
            ],
          },
        },
        { kind: 'stringLiteral', value: '"' },
      ]);
    });

    test('算術式のshiftをhere-documentとして扱わない', () => {
      const source = 'for ((i=1<<2; i<8; i++)); do\nprint "$i"\ndone\n';

      const parsed = parse(source);

      expect(parsed.lexerDiagnostics).toEqual([]);
      expect(parsed.diagnostics).toEqual([]);
    });

    test('本文のcommandやcommentを実行構文として解析しない', () => {
      const source = "cat <<'EOF'\nif ) # literal $value\nEOF\necho after\n";
      const result = parse(source);

      expect(result.lexerDiagnostics).toEqual([]);
      expect(reconstructedSource(result.lexerTokens)).toBe(source);
      expect(result.diagnostics).toEqual([]);
      expect(result.ast.syntax.body.items).toHaveLength(2);
      expect(result.ast.comments).toEqual([]);
      expect(
        requireSimpleCommand(result.ast.syntax.body.items[0]).syntax.redirects[0],
      ).toMatchObject({
        operator: '<<',
        hereDocument: {
          kind: 'hereDocument',
          header: { delimiter: 'EOF', quoted: true, stripTabs: false },
          raw: 'if ) # literal $value\n',
          close: { start: { line: 2 } },
        },
      });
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
