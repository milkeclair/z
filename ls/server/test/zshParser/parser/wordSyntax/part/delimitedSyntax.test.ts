import { describe, expect, test } from 'vitest';
import { readDelimitedSyntax } from '../../../../../src/zshParser/parser/wordSyntax/part/delimitedSyntax';

describe('readDelimitedSyntax', () => {
  describe('ドル記号の後の物理位置を判断する場合', () => {
    test('行継続の後のコマンド置換開始を返す', () => {
      const text = '$\\\n(';

      expect(readDelimitedSyntax({ text, index: 0, quote: 'none' })).toEqual({
        kind: 'commandSubstitution',
        delimiter: 'paren',
        delimiterStart: text.indexOf('('),
      });
    });

    test('行継続の後の算術展開開始を返す', () => {
      const text = '$\\\n((';

      expect(readDelimitedSyntax({ text, index: 0, quote: 'none' })).toEqual({
        kind: 'arithmeticExpansion',
        delimiter: 'arithmetic',
        delimiterStart: text.indexOf('('),
      });
    });

    test('行継続の後のパラメータ展開開始を返す', () => {
      const text = '$\\\n{name}';

      expect(readDelimitedSyntax({ text, index: 0, quote: 'double' })).toEqual({
        kind: 'parameterExpansion',
        delimiter: 'brace',
        delimiterStart: text.indexOf('{'),
      });
    });
  });

  describe('対象となる展開がない場合', () => {
    test('引用内ではプロセス置換と認識しない', () => {
      expect(readDelimitedSyntax({ text: '<(print value)', index: 0, quote: 'double' })).toBeNull();
    });

    test('変数名だけなら区切りを持たない', () => {
      expect(readDelimitedSyntax({ text: '$name', index: 0, quote: 'none' })).toBeNull();
    });
  });
});
