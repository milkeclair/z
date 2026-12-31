import { describe, expect, test } from 'vitest';
import { decodeLiteral } from '../../src/embeddedSource/literal';
import { hydrateFixture } from '../support/hydrateFixture';
import { requireFirstCommand } from '../support/requireFirstCommand';

function word(argument: string, prefix = 'run ') {
  const content = `${prefix + argument}\n`;
  const file = hydrateFixture({ file: 'literal.zsh', content });

  return { content, word: requireFirstCommand(file.analysis.ast.syntax.body).syntax.arguments[0] };
}

describe('decodeLiteral', () => {
  describe('引用符の境界を読む場合', () => {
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
  });
});

describe('decodeLiteral', () => {
  describe('二重引用内でドル記号を扱う場合', () => {
    test('二重引用のドル記号と波括弧の間の行継続を元の位置と区別する', () => {
      const raw = '"$\\\n{x}"';
      const result = decodeLiteral(word(raw).word);

      expect(result?.text).toBe('{x}');
      expect(result?.spans).toEqual([
        { start: 4, end: 5 },
        { start: 5, end: 6 },
        { start: 6, end: 7 },
      ]);
    });

    test('二重引用のドル記号と丸括弧の間の行継続は静的な文字列になる', () => {
      const raw = '"$\\\n(echo x)"';
      const result = decodeLiteral(word(raw).word);

      expect(result?.text).toBe('$(echo x)');
      expect(result?.spans[0]).toEqual({ start: 1, end: 2 });
      expect(result?.spans[1]).toEqual({ start: 4, end: 5 });
    });

    test('連結された引用部分を一つの値にする', () => {
      const raw = '\'pri\'"nt x"';
      const text = 'print x';

      const result = decodeLiteral(word(raw).word);

      expect(result?.text).toBe(text);
      expect(result?.spans).toHaveLength(text.length);
    });
  });
});

describe('decodeLiteral', () => {
  describe('ANSI引用を復号する場合', () => {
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
  });
});

describe('decodeLiteral', () => {
  describe('バイト列の境界を読む場合', () => {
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
  });
});

describe('decodeLiteral', () => {
  describe('不正なエスケープを含む場合', () => {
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
  });
});

describe('decodeLiteral', () => {
  describe('動的な展開を含む場合', () => {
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
  });
});
