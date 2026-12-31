import { describe, expect, test } from 'vitest';
import { createQueryContext, locate } from '../../../src/zshParser/astTraversal/query';
import { reconstructedSource } from '../../support/reconstructedSource';
import { astContractViolations } from './contractViolations';
import { parse, simpleCommandFromItem } from './helper';

// 直置き・置換内ともにcatのリダイレクトとして読む。後続のprintは本文に含めない。
function heredocRedirect(command: string, isNested: boolean) {
  const source = `${isNested ? `print "$(${command})"\n` : command}print after\n`;
  const parsed = parse(source);

  expect(parsed.lexerDiagnostics).toEqual([]);
  expect(parsed.diagnostics).toEqual([]);
  expect(astContractViolations({ ast: parsed.ast, tokens: parsed.tokens, source })).toEqual([]);
  expect(parsed.ast.syntax.body.items).toHaveLength(2);
  const first = simpleCommandFromItem(parsed.ast.syntax.body.items[0]);
  const after = simpleCommandFromItem(parsed.ast.syntax.body.items[1]);

  expect(after.syntax).toMatchObject({
    commandName: { value: 'print' },
    arguments: [{ raw: 'after' }],
    redirects: [],
  });

  if (isNested) {
    expect(first.syntax).toMatchObject({
      commandName: { value: 'print' },
      redirects: [],
      arguments: [
        {
          parts: [
            { kind: 'stringLiteral', value: '"' },
            { kind: 'commandSubstitution', body: { items: [expect.any(Object)] } },
            { kind: 'stringLiteral', value: '"' },
          ],
        },
      ],
    });
  }

  const substitution = first.syntax.arguments[0]?.parts[1];
  const cat =
    isNested && substitution?.kind === 'commandSubstitution'
      ? simpleCommandFromItem(substitution.body?.items[0])
      : first;

  expect(cat.syntax.commandName?.value).toBe('cat');
  expect(cat.syntax.redirects).toHaveLength(1);

  return cat.syntax.redirects[0];
}

/** 同じヒアドキュメントを通常のコマンドとコマンド置換の両方で検証する。 */
function expectHeredocContexts({
  header,
  input,
  raw,
}: {
  readonly header: string;
  readonly input: string;
  readonly raw: string;
}): void {
  for (const nested of [false, true]) {
    const redirect = heredocRedirect(`cat <<${header}\n${input}`, nested);

    expect(redirect.hereDocument?.raw).toBe(raw);
  }
}

/** 終端語には引用解除だけを適用し、元の語のASTは展開せず保持する。 */
function expectLiteralHeader({
  header,
  delimiter,
  placement = 'both',
}: {
  readonly header: string;
  readonly delimiter: string;
  readonly placement?: 'direct' | 'both';
}): void {
  for (const nested of placement === 'direct' ? [false] : [false, true]) {
    const redirect = heredocRedirect(`cat <<${header}\n) # literal\n${delimiter}\n`, nested);
    const target = redirect.target;

    expect(target?.parts).toEqual([{ kind: 'stringLiteral', range: target?.range, value: header }]);
    expect(redirect.hereDocument).toMatchObject({
      header: { delimiter },
      raw: ') # literal\n',
    });
  }
}

function expectMissingHeader(header: string): void {
  const parsed = parse(`cat <<${header}\nprint after\n`);

  expect(parsed.diagnostics).toContainEqual(expect.objectContaining({ kind: 'unexpectedToken' }));
  expect(parsed.ast.comments).toHaveLength(1);
  expect(parsed.ast.syntax.body.items).toHaveLength(2);

  const cat = simpleCommandFromItem(parsed.ast.syntax.body.items[0]);
  const after = simpleCommandFromItem(parsed.ast.syntax.body.items[1]);

  expect(cat.syntax).toMatchObject({
    commandName: { value: 'cat' },
    redirects: [{ operator: '<<', target: null, hereDocument: null }],
  });
  expect(after.syntax).toMatchObject({
    commandName: { value: 'print' },
    arguments: [{ raw: 'after' }],
    redirects: [],
  });
}

/** ヒアドキュメント本文が親の構文範囲に含まれ、本文の位置から参照できる。 */
function expectBodyLocation(header: string, bodyOffset: number): void {
  const source = `${header} <<EOF\nbody\nEOF\n`;
  const parsed = parse(source);

  expect(parsed.diagnostics).toEqual([]);
  expect(astContractViolations({ ast: parsed.ast, tokens: parsed.tokens, source })).toEqual([]);
  expect(locate(createQueryContext(parsed.ast), source.indexOf('body') + bodyOffset)).toMatchObject(
    {
      kind: 'syntax',
      node: { kind: 'hereDocument', raw: 'body\n' },
    },
  );
}

describe('Parser.parse', () => {
  describe('終端語の位置にコメントがある場合', () => {
    test('終端語の前に空白とコメントだけがある場合を診断する', () => {
      const header = ' # note';

      expectMissingHeader(header);
    });

    test('空白のないハッシュを終端語として保持する', () => {
      const header = '#EOF';

      expectMissingHeader(header);
    });

    test('行継続の後にコメントだけがある場合を診断する', () => {
      const header = '\\\n # note';

      expectMissingHeader(header);
    });
  });
});

describe('Parser.parse', () => {
  describe('終端語の行継続や入れ子を解析する場合', () => {
    test('終端語の継続行は本文を引用扱いにしない', () => {
      const source = 'cat <<EO\\\nF\n$value\nEOF\n';
      const parsed = parse(source);

      expect(parsed.lexerDiagnostics).toEqual([]);
      const cat = simpleCommandFromItem(parsed.ast.syntax.body.items[0]);
      expect(cat.syntax.redirects).toMatchObject([
        { hereDocument: { header: { delimiter: 'EOF', quoted: false } } },
      ]);
    });

    test('<<-は継続で連結した行の途中のタブを保持して終端を照合する', () => {
      const source = 'cat <<-EOF\nEO\\\n\tF\nEOF\nprint after\n';
      const parsed = parse(source);

      expect(parsed.lexerDiagnostics).toEqual([]);
      const cat = simpleCommandFromItem(parsed.ast.syntax.body.items[0]);
      expect(cat.syntax.redirects).toMatchObject([{ hereDocument: { raw: 'EO\\\n\tF\n' } }]);
      expect(parsed.ast.syntax.body.items).toHaveLength(2);
    });
  });
});

describe('Parser.parse', () => {
  describe('本文と継続行を処理する場合', () => {
    test('継続で連結された終端語を認識する', () => {
      const header = 'EOF';
      const input = 'EO\\\nF\n';
      const raw = '';

      expectHeredocContexts({ header, input, raw });
    });

    test('本文と継続で連結された終端語を閉じとして扱わない', () => {
      const header = 'EOF';
      const input = 'x\\\nEOF\n) # literal\nEOF\n';
      const raw = 'x\\\nEOF\n) # literal\n';

      expectHeredocContexts({ header, input, raw });
    });

    test('引用した終端語の本文では行継続を解除しない', () => {
      const header = "'EOF'";
      const input = 'x\\\nEOF\n';
      const raw = 'x\\\n';

      expectHeredocContexts({ header, input, raw });
    });

    test('エスケープされたバックスラッシュを本文へ残す', () => {
      const header = 'EOF';
      const input = '\\\\\nEOF\n';
      const raw = '\\\\\n';

      expectHeredocContexts({ header, input, raw });
    });
  });
});

describe('Parser.parse', () => {
  describe('終端語の展開表記と引用を解析する場合', () => {
    test('終端語の変数名を展開せず保持する', () => {
      const header = '$' + '{x}';
      const delimiter = '$' + '{x}';

      expectLiteralHeader({ header, delimiter });
    });

    test('終端語の変数展開構文では引用だけを解除する', () => {
      const header = '$' + '{x:-"E"}';
      const delimiter = '$' + '{x:-E}';

      expectLiteralHeader({ header, delimiter });
    });

    test('終端語のコマンド置換表記を実行せず保持する', () => {
      const header = '$(print x)';
      const delimiter = '$(print x)';

      expectLiteralHeader({ header, delimiter, placement: 'direct' });
    });

    test('コマンド置換表記の内側の引用符を保持する', () => {
      const header = '$(print "x")';
      const delimiter = '$(print "x")';

      expectLiteralHeader({ header, delimiter, placement: 'direct' });
    });

    test('終端語のバッククォートを実行せず保持する', () => {
      const header = `\`EOF\``;
      const delimiter = `\`EOF\``;

      expectLiteralHeader({ header, delimiter });
    });
  });
});

describe('Parser.parse', () => {
  describe('ANSI引用のバイト列を復号する場合', () => {
    test('ANSI引用のUTF-8バイトを復号する', () => {
      const header = "$'\\xc3\\xa9'";
      const delimiter = 'é';

      expectLiteralHeader({ header, delimiter });
    });

    test('ANSI引用のBOMを保持する', () => {
      const header = "$'\\xef\\xbb\\xbfEOF'";
      const delimiter = '\ufeffEOF';

      expectLiteralHeader({ header, delimiter });
    });
  });
});

describe('Parser.parse', () => {
  describe('ANSI引用の文字とエスケープを処理する場合', () => {
    test('ANSI引用の通常文字列を読む', () => {
      const header = "$'EOF'";
      const delimiter = 'EOF';

      expectLiteralHeader({ header, delimiter });
    });

    test('ANSI引用の16進エスケープを復号する', () => {
      const header = "$'E\\x4fF'";
      const delimiter = 'EOF';

      expectLiteralHeader({ header, delimiter });
    });

    test('ANSI引用の8進エスケープを復号する', () => {
      const header = "$'E\\117F'";
      const delimiter = 'EOF';

      expectLiteralHeader({ header, delimiter });
    });

    test('ANSI引用の4桁Unicodeを復号する', () => {
      const header = "$'E\\u004fF'";
      const delimiter = 'EOF';

      expectLiteralHeader({ header, delimiter });
    });

    test('ANSI引用の8桁Unicodeを復号する', () => {
      const header = "$'E\\U0000004fF'";
      const delimiter = 'EOF';

      expectLiteralHeader({ header, delimiter });
    });

    test('ANSI引用の未知のエスケープを文字として扱う', () => {
      const header = "$'E\\qF'";
      const delimiter = 'EqF';

      expectLiteralHeader({ header, delimiter });
    });

    test('ANSI引用のタブを復号する', () => {
      const header = "$'E\\tF'";
      const delimiter = 'E\tF';

      expectLiteralHeader({ header, delimiter });
    });
  });
});

describe('Parser.parse', () => {
  describe('終端語の通常引用とエスケープを処理する場合', () => {
    test('二重引用内の通常文字へのバックスラッシュを保持する', () => {
      const header = '"E\\OF"';
      const delimiter = 'E\\OF';

      expectLiteralHeader({ header, delimiter });
    });

    test('引用外のバックスラッシュを解除する', () => {
      const header = 'E\\OF';
      const delimiter = 'EOF';

      expectLiteralHeader({ header, delimiter });
    });

    test('途中にある二重引用を解除する', () => {
      const header = 'E"OF"';
      const delimiter = 'EOF';

      expectLiteralHeader({ header, delimiter });
    });

    test('単引用内のタブを保持する', () => {
      const header = "'\tEOF'";
      const delimiter = '\tEOF';

      expectLiteralHeader({ header, delimiter });
    });

    test('<<-は終端語自体の先頭タブも除く', () => {
      const source = "cat <<-'\tEOF'\n\tbody\n\tEOF\nprint after\n";
      const parsed = parse(source);

      expect(parsed.lexerDiagnostics).toEqual([]);
      expect(parsed.ast.syntax.body.items).toHaveLength(2);
      expect(
        simpleCommandFromItem(parsed.ast.syntax.body.items[0]).syntax.redirects[0].hereDocument,
      ).toMatchObject({
        header: { delimiter: 'EOF' },
        raw: '\tbody\n',
      });
    });
  });
});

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
  describe('複数のヒアドキュメントを対応付ける場合', () => {
    test('置換の内外で別々のheredocキューを保持する', () => {
      const source = 'cat <<OUT $(cat <<IN\ninner\nIN\n)\nouter\nOUT\n';
      const parsed = parse(source);

      expect(parsed.diagnostics).toEqual([]);
      expect(astContractViolations({ ast: parsed.ast, tokens: parsed.tokens, source })).toEqual([]);
      const outer = simpleCommandFromItem(parsed.ast.syntax.body.items[0]);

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
      expect(simpleCommandFromItem(parsed.ast.syntax.body.items[0]).syntax.arguments[0].raw).toBe(
        '$(printf x\n)',
      );
      expect(
        simpleCommandFromItem(parsed.ast.syntax.body.items[0]).syntax.redirects[0].hereDocument
          ?.raw,
      ).toBe('body\n');
      expect(astContractViolations({ ast: parsed.ast, tokens: parsed.tokens, source })).toEqual([]);
    });

    test('条件の置換内のheredocが外側の字句状態を変えない', () => {
      const source = '[[ $(cat <<EOF\n(( literal\nEOF\n) == x ]]\necho ok # trailing\n';
      const parsed = parse(source);

      expect(parsed.diagnostics).toEqual([]);
      expect(parsed.ast.comments).toMatchObject([{ text: '# trailing' }]);
      expect(simpleCommandFromItem(parsed.ast.syntax.body.items[1]).syntax.arguments).toMatchObject(
        [{ raw: 'ok' }],
      );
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
      const argument = simpleCommandFromItem(result.ast.syntax.body.items[0]).syntax.arguments[0];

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
        simpleCommandFromItem(result.ast.syntax.body.items[0]).syntax.redirects[0],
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
  describe('本文の終端と未終端を対応させる場合', () => {
    test('同じ行の複数here-documentを出現順に対応させる', () => {
      const result = parse('cat <<A <<-B\none\nA\n\ttwo\n\tB\n');
      const redirects = simpleCommandFromItem(result.ast.syntax.body.items[0]).syntax.redirects;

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
        simpleCommandFromItem(result.ast.syntax.body.items[0]).syntax.redirects[0].hereDocument,
      ).toMatchObject({ raw: 'body\n', close: null });
    });
  });
});
