import { describe, expect, test } from 'vitest';
import { decodeLiteral, literalValue } from '../../src/embeddedSource/literal';
import { codeRange, flattenSourceMap } from '../../src/embeddedSource/sourceMap';
import { hydrateFixture } from '../support/hydrateFixture';
import { requireFirstCommand } from '../support/requireFirstCommand';

function word(argument: string, prefix = 'run ') {
  const content = `${prefix + argument}\n`;
  const file = hydrateFixture({ file: 'literal.zsh', content });

  return { content, word: requireFirstCommand(file.analysis.ast.syntax.body).syntax.arguments[0] };
}

describe('decodeLiteral', () => {
  describe('静的な引用を取り除く場合', () => {
    test('未完引用は完成モードで拒否し、編集モードでは保持する', () => {
      const input = word("'print x").word;

      expect(decodeLiteral(input)).toBeNull();
      expect(decodeLiteral(input, 'editing')).toMatchObject({
        text: 'print x\n',
        unterminated: true,
      });
    });

    test('単引用を取り除き中の二重引用を保持する', () => {
      const raw = '\'print "$1"\'';
      const text = 'print "$1"';

      const result = decodeLiteral(word(raw).word);

      expect(result?.text).toBe(text);
      expect(result?.spans).toHaveLength(text.length);
    });

    test('二重引用のエスケープを取り除く', () => {
      const raw = String.raw`"print \"\$1\""`;
      const text = 'print "$1"';

      const result = decodeLiteral(word(raw).word);

      expect(result?.text).toBe(text);
      expect(result?.spans).toHaveLength(text.length);
    });

    test('連結された引用部分を一つの値にする', () => {
      const raw = '\'pri\'"nt x"';
      const text = 'print x';

      const result = decodeLiteral(word(raw).word);

      expect(result?.text).toBe(text);
      expect(result?.spans).toHaveLength(text.length);
    });

    test('ANSI引用の改行を復号する', () => {
      const raw = String.raw`$'print x\nmissing'`;
      const text = 'print x\nmissing';

      const result = decodeLiteral(word(raw).word);

      expect(result?.text).toBe(text);
      expect(result?.spans).toHaveLength(text.length);
    });

    test('ANSI引用の日本語Unicodeを復号する', () => {
      const raw = String.raw`$'\x70rint \u65e5\u672c'`;
      const text = 'print 日本';

      const result = decodeLiteral(word(raw).word);

      expect(result?.text).toBe(text);
      expect(result?.spans).toHaveLength(text.length);
    });

    test('ANSI引用の日本語UTF-8バイトを復号する', () => {
      const raw = String.raw`$'\xe6\x97\xa5\xe6\x9c\xac'`;
      const text = '日本';

      const result = decodeLiteral(word(raw).word);

      expect(result?.text).toBe(text);
      expect(result?.spans).toHaveLength(text.length);
    });

    test('UTF-8の4バイト文字は2つのUTF-16単位に同じ元範囲を対応付ける', () => {
      const raw = String.raw`$'\xf0\x9f\x98\x80'`;
      const result = decodeLiteral(word(raw).word);

      expect(result?.text).toBe('😀');
      expect(result?.spans).toEqual([
        { start: 2, end: 18 },
        { start: 2, end: 18 },
      ]);
    });

    test('UTF-8の途中でバイト列が終わる値は解析を保留する', () => {
      const raw = String.raw`$'\xe6\x97'`;

      expect(decodeLiteral(word(raw).word)).toBeNull();
    });

    test('バイト列を普通の文字の前後で独立して復号する', () => {
      const raw = String.raw`$'\xe6\x97\xa5x\xe6\x9c\xac'`;
      const result = decodeLiteral(word(raw).word);

      expect(result?.text).toBe('日x本');
      expect(result?.spans).toEqual([
        { start: 2, end: 14 },
        { start: 14, end: 15 },
        { start: 15, end: 27 },
      ]);
    });

    test('引用外の行継続を取り除く', () => {
      const raw = 'pri\\\nnt';
      const text = 'print';

      const result = decodeLiteral(word(raw).word);

      expect(result?.text).toBe(text);
      expect(result?.spans).toHaveLength(text.length);
    });

    test('数字のないANSI escapeがNULになる場合は解析を保留する', () => {
      expect(decodeLiteral(word(String.raw`$'\x'`).word)).toBeNull();
      expect(decodeLiteral(word(String.raw`$'\u'`).word)).toBeNull();
    });

    test('サロゲートを含むコード文字列の解析を保留する', () => {
      const raw = String.raw`$'\uD800'`;

      expect(decodeLiteral(word(raw).word)).toBeNull();
    });

    test('Unicode上限を越えるコード文字列の解析を保留する', () => {
      const raw = String.raw`$'\Uffffffff'`;

      expect(decodeLiteral(word(raw).word)).toBeNull();
    });

    test('変数だけからなる文字列の解析を保留する', () => {
      const raw = '"$code"';

      expect(decodeLiteral(word(raw).word)).toBeNull();
    });

    test('コマンド置換を含む文字列の解析を保留する', () => {
      const raw = '"print $(run)"';

      expect(decodeLiteral(word(raw).word)).toBeNull();
    });

    test('算術展開を含む文字列の解析を保留する', () => {
      const raw = '"print $((1+2))"';

      expect(decodeLiteral(word(raw).word)).toBeNull();
    });

    test('名前付きprefixを除去しても元のspanを保持する', () => {
      const input = word("code='missing'");
      const decoded = decodeLiteral(input.word);

      expect(decoded).not.toBeNull();

      if (!decoded) {
        return;
      }

      const source = literalValue(decoded, 'code='.length);
      const range = codeRange(flattenSourceMap({ word: input.word, literal: source }), {
        start: { offset: 0, line: 0, character: 0 },
        end: { offset: 7, line: 0, character: 7 },
      });

      expect(input.content.slice(range.start.offset, range.end.offset)).toBe('missing');
      expect(range.start.character).toBe(10);
    });

    test('ANSI escapeと複数行を元の文字列位置へ戻す', () => {
      const input = word(String.raw`$'print ok\n\x6dissing'`, '  run ');
      const decoded = decodeLiteral(input.word);

      if (!decoded) {
        throw new Error('static literal expected');
      }

      const start = decoded.text.indexOf('missing');
      const range = codeRange(flattenSourceMap({ word: input.word, literal: decoded }), {
        start: { offset: start, line: 1, character: 0 },
        end: { offset: start + 'missing'.length, line: 1, character: 7 },
      });

      expect(input.content.slice(range.start.offset, range.end.offset)).toBe(
        String.raw`\x6dissing`,
      );
      expect(range.start.line).toBe(0);
    });
  });
});
