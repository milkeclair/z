import { describe, expect, test, vi } from 'vitest';
import { decodeDelimiter } from '../../../src/zshGrammar/delimiters/decodeDelimiter';
import { parse, requireSimpleCommand } from '../../zshParser/parser/helper';
import { heredocRedirect } from '../../zshParser/parser/heredocRedirect';

describe('decodeDelimiter', () => {
  describe('終端語の引用とタブを解釈する場合', () => {
    test('タブ除去指定がある場合に引用を外して先頭のタブを除去する', () => {
      const readRegion = vi
        .fn<Parameters<typeof decodeDelimiter>[0]['readRegion']>()
        .mockReturnValue(null);
      const raw = '"\tEOF"';

      expect(decodeDelimiter({ raw, shouldStripTabs: true, readRegion })).toEqual({
        delimiter: 'EOF',
        quoted: true,
      });
      expect(decodeDelimiter({ raw, shouldStripTabs: false, readRegion })).toEqual({
        delimiter: '\tEOF',
        quoted: true,
      });
      expect(readRegion).not.toHaveBeenCalled();
    });
  });
});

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

describe('Parser.parse', () => {
  describe('終端語の展開表記と引用を解析する場合', () => {
    test('終端語の変数名を展開せず保持する', () => {
      expectLiteralHeader({ header: '$' + '{x}', delimiter: '$' + '{x}' });
    });

    test('終端語の変数展開構文では引用だけを解除する', () => {
      expectLiteralHeader({ header: '$' + '{x:-"E"}', delimiter: '$' + '{x:-E}' });
    });

    test('終端語のコマンド置換表記を実行せず保持する', () => {
      expectLiteralHeader({ header: '$(print x)', delimiter: '$(print x)', placement: 'direct' });
    });

    test('コマンド置換表記の内側の引用符を保持する', () => {
      expectLiteralHeader({
        header: '$(print "x")',
        delimiter: '$(print "x")',
        placement: 'direct',
      });
    });

    test('終端語のバッククォートを実行せず保持する', () => {
      expectLiteralHeader({ header: `\`EOF\``, delimiter: `\`EOF\`` });
    });
  });
});

describe('Parser.parse', () => {
  describe('終端語の通常引用とエスケープを処理する場合', () => {
    test('二重引用内の通常文字へのバックスラッシュを保持する', () => {
      expectLiteralHeader({ header: '"E\\OF"', delimiter: 'E\\OF' });
    });

    test('引用外のバックスラッシュを解除する', () => {
      expectLiteralHeader({ header: 'E\\OF', delimiter: 'EOF' });
    });

    test('途中にある二重引用を解除する', () => {
      expectLiteralHeader({ header: 'E"OF"', delimiter: 'EOF' });
    });

    test('単引用内のタブを保持する', () => {
      expectLiteralHeader({ header: "'\tEOF'", delimiter: '\tEOF' });
    });

    test('<<-は終端語自体の先頭タブも除く', () => {
      const source = "cat <<-'\tEOF'\n\tbody\n\tEOF\nprint after\n";
      const parsed = parse(source);

      expect(parsed.lexerDiagnostics).toEqual([]);
      expect(parsed.ast.syntax.body.items).toHaveLength(2);
      expect(
        requireSimpleCommand(parsed.ast.syntax.body.items[0]).syntax.redirects[0].hereDocument,
      ).toMatchObject({
        header: { delimiter: 'EOF' },
        raw: '\tbody\n',
      });
    });
  });
});

describe('Parser.parse', () => {
  describe('ANSI引用のバイト列を復号する場合', () => {
    test('ANSI引用のUTF-8バイトを復号する', () => {
      expectLiteralHeader({ header: "$'\\xc3\\xa9'", delimiter: 'é' });
    });

    test('ANSI引用のBOMを保持する', () => {
      expectLiteralHeader({ header: "$'\\xef\\xbb\\xbfEOF'", delimiter: '\ufeffEOF' });
    });
  });
});

describe('Parser.parse', () => {
  describe('ANSI引用の文字とエスケープを処理する場合', () => {
    test('ANSI引用の通常文字列を読む', () => {
      expectLiteralHeader({ header: "$'EOF'", delimiter: 'EOF' });
    });

    test('ANSI引用の16進エスケープを復号する', () => {
      expectLiteralHeader({ header: "$'E\\x4fF'", delimiter: 'EOF' });
    });

    test('ANSI引用の8進エスケープを復号する', () => {
      expectLiteralHeader({ header: "$'E\\117F'", delimiter: 'EOF' });
    });

    test('ANSI引用の4桁Unicodeを復号する', () => {
      expectLiteralHeader({ header: "$'E\\u004fF'", delimiter: 'EOF' });
    });

    test('ANSI引用の8桁Unicodeを復号する', () => {
      expectLiteralHeader({ header: "$'E\\U0000004fF'", delimiter: 'EOF' });
    });

    test('ANSI引用の未知のエスケープを文字として扱う', () => {
      expectLiteralHeader({ header: "$'E\\qF'", delimiter: 'EqF' });
    });

    test('ANSI引用のタブを復号する', () => {
      expectLiteralHeader({ header: "$'E\\tF'", delimiter: 'E\tF' });
    });
  });
});
