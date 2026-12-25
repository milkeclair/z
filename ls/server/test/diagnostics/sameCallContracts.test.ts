import { describe, expect, test } from 'vitest';
import { sameCallContracts } from '../../src/diagnostics/sameCallContracts';
import { projectFileFunctions } from '../../src/refreshFunctions/projectFileFunctions';
import { createZshFileHydration } from '../../src/zshHydrator';

function targets(annotation: string) {
  const sourceFile = 'fixture.zsh';

  return projectFileFunctions(
    createZshFileHydration({
      sourceFile,
      file: sourceFile,
      content: `# $code${annotation}: commands\nhelper() { : }`,
    }),
  );
}

describe('sameCallContracts', () => {
  describe('コード型の除外値の契約を比較する場合', () => {
    test('同じ除外値なら順序と重複に依存しない', () => {
      const original = targets(" [code | 'one' | 'two']");
      const reordered = targets(" [code | 'two' | 'one' | 'one']");

      expect(sameCallContracts(original, reordered)).toBe(true);
    });

    test('コード型の指定がない場合と除外値のないコード型を区別する', () => {
      expect(sameCallContracts(targets(''), targets(' [code]'))).toBe(false);
    });

    test('除外値が異なれば引数の契約が変化する', () => {
      expect(sameCallContracts(targets(" [code | 'one']"), targets(" [code | 'two']"))).toBe(false);
    });
  });
});
