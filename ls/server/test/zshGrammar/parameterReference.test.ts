import { describe, expect, test } from 'vitest';
import { readParameterReference } from '../../src/zshGrammar/parameterReference';

describe('readParameterReference', () => {
  describe('静的なパラメータを分類する場合', () => {
    test('位置引数の表記と波括弧の有無を保持する', () => {
      expect(readParameterReference('$01')).toEqual({
        kind: 'positional',
        name: '01',
        braced: false,
      });
      expect(readParameterReference(`\${\\\n1}`)).toEqual({
        kind: 'positional',
        name: '1',
        braced: true,
      });
    });

    test('可変長引数の論理名を読み取る', () => {
      expect(readParameterReference('$\\\n@')).toEqual({
        kind: 'all',
        name: '@',
        braced: false,
      });
      expect(readParameterReference('$*')).toEqual({
        kind: 'all',
        name: '*',
        braced: false,
      });
    });

    test('波括弧で囲まれた変数名の行継続を無視する', () => {
      expect(readParameterReference(`\${na\\\nme}`)).toEqual({
        kind: 'named',
        name: 'name',
        braced: true,
      });
    });
  });
});

describe('readParameterReference', () => {
  describe('静的な添字の表記を分類する場合', () => {
    test('変数と名前付き添字を区別する', () => {
      expect(readParameterReference('$args[option]')).toEqual({
        kind: 'subscript',
        base: 'args',
        key: 'option',
        keyKind: 'named',
      });
    });

    test('数字の添字の先頭の0を保持する', () => {
      expect(readParameterReference('$args[01]')).toEqual({
        kind: 'subscript',
        base: 'args',
        key: '01',
        keyKind: 'numeric',
      });
    });

    test('数字で始まる名前付き添字を区別する', () => {
      expect(readParameterReference('$args[1key]')).toEqual({
        kind: 'subscript',
        base: 'args',
        key: '1key',
        keyKind: 'mixed',
      });
    });
  });

  describe('静的に解釈できないパラメータの場合', () => {
    test('動的な添字や空の添字は分類しない', () => {
      expect(readParameterReference('$args[bad-key]')).toBeNull();
      expect(readParameterReference('$args[]')).toBeNull();
    });

    test('デフォルト値を含む展開や参照でない文字列は分類しない', () => {
      expect(readParameterReference(`\${value:-fallback}`)).toBeNull();
      expect(readParameterReference('name')).toBeNull();
    });
  });
});
