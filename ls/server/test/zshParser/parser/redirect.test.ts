import { describe, expect, test } from 'vitest';
import { listItem } from '../../support/listItem';
import { parse } from './helper';
import { expectHeredoc } from './heredocRedirect';

describe('Parser.parse', () => {
  describe('リダイレクトを単語と区別する場合', () => {
    test('fd付きredirectはargumentにしない', () => {
      const result = parse('echo ok 2>&1\n');
      const command = listItem(result.ast.syntax.body.items[0]).simple;

      expect(result.diagnostics).toEqual([]);
      expect(command.syntax.arguments).toMatchObject([{ raw: 'ok' }]);
      expect(command.syntax.redirects).toMatchObject([{ operator: '2>&', target: { raw: '1' } }]);
    });

    test('演算子から離れた数値は引数になる', () => {
      const result = parse('echo 2 >out');
      const command = listItem(result.ast.syntax.body.items[0]).simple;

      expect(result.diagnostics).toEqual([]);
      expect(command.syntax.arguments).toMatchObject([{ raw: '2' }]);
      expect(command.syntax.redirects).toMatchObject([{ operator: '>', target: { raw: 'out' } }]);
    });

    test('プロセス置換を引数に保持し後続のリダイレクトだけを読む', () => {
      const result = parse('echo >(print x) >out');
      const command = listItem(result.ast.syntax.body.items[0]).simple;

      expect(result.diagnostics).toEqual([]);
      expect(command.syntax.arguments).toMatchObject([
        { raw: '>(print x)', parts: [{ kind: 'processSubstitution', direction: 'output' }] },
      ]);
      expect(command.syntax.redirects).toMatchObject([{ operator: '>', target: { raw: 'out' } }]);
    });

    test('対象がないリダイレクトも演算子と診断を保持する', () => {
      const result = parse('echo >');
      const command = listItem(result.ast.syntax.body.items[0]).simple;

      expect(command.syntax.arguments).toEqual([]);
      expect(command.syntax.redirects).toMatchObject([{ operator: '>', target: null }]);
      expect(result.diagnostics).toMatchObject([
        { kind: 'unexpectedToken', message: 'Missing redirect target after >' },
      ]);
    });
  });
});

describe('Parser.parse', () => {
  describe('終端語の展開表記と引用を解析する場合', () => {
    test('終端語の変数名を展開せず保持する', () => {
      expectHeredoc({ header: '$' + '{x}', delimiter: '$' + '{x}' });
    });

    test('終端語の変数展開構文では引用だけを解除する', () => {
      expectHeredoc({ header: '$' + '{x:-"E"}', delimiter: '$' + '{x:-E}' });
    });

    test('終端語のコマンド置換表記を実行せず保持する', () => {
      expectHeredoc({ header: '$(print x)', delimiter: '$(print x)', placement: 'direct' });
    });

    test('コマンド置換表記の内側の引用符を保持する', () => {
      expectHeredoc({
        header: '$(print "x")',
        delimiter: '$(print "x")',
        placement: 'direct',
      });
    });

    test('終端語のバッククォートを実行せず保持する', () => {
      expectHeredoc({ header: `\`EOF\``, delimiter: `\`EOF\`` });
    });
  });
});

describe('Parser.parse', () => {
  describe('終端語の通常引用とエスケープを処理する場合', () => {
    test('二重引用内の通常文字へのバックスラッシュを保持する', () => {
      expectHeredoc({ header: '"E\\OF"', delimiter: 'E\\OF' });
    });

    test('引用外のバックスラッシュを解除する', () => {
      expectHeredoc({ header: 'E\\OF', delimiter: 'EOF' });
    });

    test('途中にある二重引用を解除する', () => {
      expectHeredoc({ header: 'E"OF"', delimiter: 'EOF' });
    });

    test('単引用内のタブを保持する', () => {
      expectHeredoc({ header: "'\tEOF'", delimiter: '\tEOF' });
    });

    test('<<-は終端語自体の先頭タブも除く', () => {
      const source = "cat <<-'\tEOF'\n\tbody\n\tEOF\nprint after\n";
      const parsed = parse(source);

      expect(parsed.lexer.diagnostics).toEqual([]);
      expect(parsed.ast.syntax.body.items).toHaveLength(2);
      expect(
        listItem(parsed.ast.syntax.body.items[0]).simple.syntax.redirects[0].hereDocument,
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
      expectHeredoc({ header: "$'\\xc3\\xa9'", delimiter: 'é' });
    });

    test('ANSI引用のBOMを保持する', () => {
      expectHeredoc({ header: "$'\\xef\\xbb\\xbfEOF'", delimiter: '\ufeffEOF' });
    });
  });
});

describe('Parser.parse', () => {
  describe('ANSI引用の文字とエスケープを処理する場合', () => {
    test('ANSI引用の通常文字列を読む', () => {
      expectHeredoc({ header: "$'EOF'", delimiter: 'EOF' });
    });

    test('ANSI引用の16進エスケープを復号する', () => {
      expectHeredoc({ header: "$'E\\x4fF'", delimiter: 'EOF' });
    });

    test('ANSI引用の8進エスケープを復号する', () => {
      expectHeredoc({ header: "$'E\\117F'", delimiter: 'EOF' });
    });

    test('ANSI引用の4桁Unicodeを復号する', () => {
      expectHeredoc({ header: "$'E\\u004fF'", delimiter: 'EOF' });
    });

    test('ANSI引用の8桁Unicodeを復号する', () => {
      expectHeredoc({ header: "$'E\\U0000004fF'", delimiter: 'EOF' });
    });

    test('ANSI引用の未知のエスケープを文字として扱う', () => {
      expectHeredoc({ header: "$'E\\qF'", delimiter: 'EqF' });
    });

    test('ANSI引用のタブを復号する', () => {
      expectHeredoc({ header: "$'E\\tF'", delimiter: 'E\tF' });
    });
  });
});

describe('Parser.parse', () => {
  describe('本文と継続行を処理する場合', () => {
    test('継続で連結された終端語を認識する', () => {
      const header = 'EOF';
      const input = 'EO\\\nF\n';
      const raw = '';

      expectHeredoc({ header, input, raw });
    });

    test('本文と継続で連結された終端語を閉じとして扱わない', () => {
      const header = 'EOF';
      const input = 'x\\\nEOF\n) # literal\nEOF\n';
      const raw = 'x\\\nEOF\n) # literal\n';

      expectHeredoc({ header, input, raw });
    });

    test('引用した終端語の本文では行継続を解除しない', () => {
      const header = "'EOF'";
      const input = 'x\\\nEOF\n';
      const raw = 'x\\\n';

      expectHeredoc({ header, input, raw });
    });

    test('エスケープされたバックスラッシュを本文へ残す', () => {
      const header = 'EOF';
      const input = '\\\\\nEOF\n';
      const raw = '\\\\\n';

      expectHeredoc({ header, input, raw });
    });
  });
});
