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

      expect(readDelimitedSyntax({ text, index: 0, quote: 'none' })).toEqual({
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

    test('二重引用内で行継続後の括弧を展開として扱わない', () => {
      const text = '$\\\n(';

      expect(readDelimitedSyntax({ text, index: 0, quote: 'double' })).toBeNull();
    });

    test('二重引用内で行継続後の二重括弧も算術展開にしない', () => {
      const text = '$\\\n((';

      expect(readDelimitedSyntax({ text, index: 0, quote: 'double' })).toBeNull();
    });

    test('変数名だけなら区切りを持たない', () => {
      expect(readDelimitedSyntax({ text: '$name', index: 0, quote: 'none' })).toBeNull();
    });
  });
});
