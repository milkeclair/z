import { describe, expect, test } from 'vitest';
import {
  delimitedEnd,
  hereDocDelimiter,
  hereDocHeader,
  unquoteWord,
} from '../../src/zshGrammar/delimiters';

describe('delimitedEnd', () => {
  describe('入れ子の区切りを読む場合', () => {
    test('引用された閉じ括弧を外側の閉じ括弧として扱わない', () => {
      const text = "(print 'a)b') tail";

      expect(delimitedEnd({ text, start: 0, kind: 'paren' })).toBe(text.indexOf(' tail'));
    });

    test('caseのpattern終端とsubshell終端を区別する', () => {
      const text = '(case x in a) print ok;; esac) tail';

      expect(delimitedEnd({ text, start: 0, kind: 'paren' })).toBe(text.indexOf(' tail'));
    });

    test('二重引用内の算術展開を読み終えて外側の引用を閉じる', () => {
      const text = '"$((1+2))" tail';

      expect(delimitedEnd({ text, start: 0, kind: 'double' })).toBe(text.indexOf(' tail'));
    });

    test('ヒアドキュメント本文にある閉じ括弧を読み飛ばす', () => {
      const text = '(cat <<EOF\n)\nEOF\n) tail';

      expect(delimitedEnd({ text, start: 0, kind: 'paren' })).toBe(text.indexOf(' tail'));
    });

    test('複数のヒアドキュメントの本文を宣言順に読む', () => {
      const text = '(cat <<A <<B\n)\nA\n)\nB\n) tail';

      expect(delimitedEnd({ text, start: 0, kind: 'paren' })).toBe(text.indexOf(' tail'));
    });

    test('入れ子のcaseから外側のcaseのpatternに戻る', () => {
      const text = '(case x in a) case y in b) print ok;; esac;; esac) tail';

      expect(delimitedEnd({ text, start: 0, kind: 'paren' })).toBe(text.indexOf(' tail'));
    });

    test('ヒアドキュメントの終端が不足するとnullを返す', () => {
      const text = '(cat <<EOF\n)';

      expect(delimitedEnd({ text, start: 0, kind: 'paren' })).toBeNull();
    });
  });
});

describe('hereDocDelimiter', () => {
  test('引用された終端語では行継続後の波括弧とドル記号を保持する', () => {
    const raw = '"$\\\n{x}"';

    expect(hereDocDelimiter(raw)).toEqual({ delimiter: `\${x}`, quoted: true });
  });

  describe('引用された終端語を読む場合', () => {
    test('引用符を除去し本文展開を抑制する指定を保持する', () => {
      expect(hereDocDelimiter('"EOF"')).toEqual({ delimiter: 'EOF', quoted: true });
    });
  });
});

describe('hereDocHeader', () => {
  describe('タブ除去を指定するヘッダーを読む場合', () => {
    test('終端語とヘッダーの終端位置を保持する', () => {
      const text = "<<-'EOF'\n";

      expect(hereDocHeader(text, 0)).toEqual({
        delimiter: 'EOF',
        quoted: true,
        stripTabs: true,
        end: text.indexOf('\n'),
      });
    });
  });
});

describe('unquoteWord', () => {
  describe('静的な単語の引用を外す場合', () => {
    test('引用符を含む名前を静的な文字列に戻す', () => {
      expect(unquoteWord("'hello world'")).toBe('hello world');
    });
  });
});
