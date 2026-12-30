import { describe, expect, test } from 'vitest';
import { ClassFixture } from '../../zshHydrator/classFixture';
import { astContractViolations } from './contractViolations';

describe('astContractViolations', () => {
  describe('クラスの情報を付加した場合', () => {
    test('構文ノードと原文の位置関係を維持する', () => {
      const { source, fixture } = ClassFixture;
      const file = fixture();
      expect(
        astContractViolations({ ast: file.analysis.ast, tokens: file.analysis.tokens, source }),
      ).toEqual([]);
    });
  });
});
