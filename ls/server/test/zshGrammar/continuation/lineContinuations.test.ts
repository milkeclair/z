import { describe, expect, test } from 'vitest';
import { skipLineContinuations } from '../../../src/zshGrammar/continuation/lineContinuations';

describe('skipLineContinuations', () => {
  describe('論理文字列の物理位置を取得する場合', () => {
    test('連続する行継続を元の文字列の位置を保って越える', () => {
      const text = '$\\\n\\\n(';

      expect(skipLineContinuations(text, 1)).toBe(text.indexOf('('));
    });

    test('通常のバックスラッシュでは進まない', () => {
      expect(skipLineContinuations('$\\x', 1)).toBe(1);
    });

    test('zshの論理行継続でないCRLFを消費しない', () => {
      expect(skipLineContinuations('$\\\r\n', 1)).toBe(1);
    });
  });
});
