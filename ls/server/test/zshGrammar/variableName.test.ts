import { describe, expect, test } from 'vitest';
import { readVariableName } from '../../src/zshGrammar/variableName';

describe('readVariableName', () => {
  describe('ASCII変数名を読み取る場合', () => {
    test('英字とアンダースコアから始まる名前を受け入れる', () => {
      expect(readVariableName('A')).toBe(1);
      expect(readVariableName('_')).toBe(1);
      expect(readVariableName('_name2')).toBe('_name2'.length);
    });

    test('後続の数字を含む名前を区切り文字まで読み取る', () => {
      expect(readVariableName('$name_1[2]', { start: 1 })).toBe('$name_1'.length);
    });

    test('開始位置が数字・非ASCII文字・空文字列であればnullを返す', () => {
      expect(readVariableName('12_key')).toBeNull();
      expect(readVariableName('あ')).toBeNull();
      expect(readVariableName('')).toBeNull();
    });

    test('区切り記号や非ASCII文字で読み取りを止める', () => {
      expect(readVariableName('name-2')).toBe('name'.length);
      expect(readVariableName('nameあ')).toBe('name'.length);
    });
  });

  describe('行継続を明示的に読み飛ばす場合', () => {
    test('数字と英字を含む名前の物理終端を返す', () => {
      const name = 'na\\\n2\\\nme';
      const input = `${name}-suffix`;

      expect(readVariableName(input, { skipContinuations: true })).toBe(name.length);
      expect(readVariableName(input)).toBe(2);
    });

    test('名前の後の行継続や不正な開始位置を含めない', () => {
      expect(readVariableName('name\\\n-', { skipContinuations: true })).toBe('name'.length);
      expect(readVariableName('\\\nname', { skipContinuations: true })).toBeNull();
    });
  });
});
