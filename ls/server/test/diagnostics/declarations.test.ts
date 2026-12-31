import { describe, expect, test } from 'vitest';
import { collectDeclarations, type DeclarationFact } from '../../src/diagnostics/declarations';
import { declarationFixture } from '../support/declarationFixture';

describe('collectDeclarations', () => {
  describe('空の宣言を生成する場合', () => {
    test('各記号表が空である', () => {
      const declarations = collectDeclarations().symbols;

      expect(declarations).toEqual({
        aliases: new Set(),
        globalAliases: new Set(),
        suffixAliases: new Set(),
        autoloads: new Set(),
        builtins: new Set(),
      });
    });
  });
});

describe('extend', () => {
  describe('親とローカルの宣言を結合する場合', () => {
    test('ローカルに追加された名前を親と分けて保持する', () => {
      const parent = { ...declarationFixture(), aliases: new Set(['first']) };
      const local = { ...declarationFixture(), aliases: new Set(['second']) };

      const merged = collectDeclarations({ sources: [local] }).extend(parent);

      expect([...merged.aliases]).toEqual(['first', 'second']);
      expect([...parent.aliases]).toEqual(['first']);
      expect([...local.aliases]).toEqual(['second']);
      expect(merged.builtins).toBe(parent.builtins);
    });

    test('ローカルが親の部分集合なら既存の記号表を共有する', () => {
      const parent = { ...declarationFixture(), aliases: new Set(['first', 'second']) };
      const local = { ...declarationFixture(), aliases: new Set(['second']) };

      const merged = collectDeclarations({ sources: [local] }).extend(parent);

      expect(merged.aliases).toBe(parent.aliases);
    });
  });
});

describe('matches', () => {
  describe('宣言の同値性を判断する場合', () => {
    test('順序の異なる同じ名前の集合は同値とする', () => {
      const first = { ...declarationFixture(), autoloads: new Set(['a', 'b']) };
      const second = { ...declarationFixture(), autoloads: new Set(['b', 'a']) };

      expect(collectDeclarations({ sources: [first] }).matches(second)).toBe(true);
    });

    test('異なる種類の名前が一致しても同値としない', () => {
      const first = { ...declarationFixture(), aliases: new Set(['a']) };
      const second = { ...declarationFixture(), globalAliases: new Set(['a']) };

      expect(collectDeclarations({ sources: [first] }).matches(second)).toBe(false);
    });
  });
});

describe('materializeDeclarations', () => {
  describe('ファイル中の宣言を記号表へ集約する場合', () => {
    test('同名の宣言を重複除去しながら種別ごとの出現順を保持する', () => {
      const facts: readonly DeclarationFact[] = [
        { kind: 'aliases', name: 'first' },
        { kind: 'globalAliases', name: 'first' },
        { kind: 'aliases', name: 'second' },
        { kind: 'aliases', name: 'first' },
        { kind: 'builtins', name: 'sysread' },
      ];

      const declarations = collectDeclarations({ facts }).symbols;

      expect([...declarations.aliases]).toEqual(['first', 'second']);
      expect([...declarations.globalAliases]).toEqual(['first']);
      expect([...declarations.builtins]).toEqual(['sysread']);
      expect([...declarations.suffixAliases]).toEqual([]);
      expect([...declarations.autoloads]).toEqual([]);
    });

    test('宣言のないファイルは空の記号表を得る', () => {
      expect(collectDeclarations({ facts: [] }).symbols).toEqual({
        aliases: new Set(),
        globalAliases: new Set(),
        suffixAliases: new Set(),
        autoloads: new Set(),
        builtins: new Set(),
      });
    });
  });
});

describe('combineDeclarations', () => {
  describe('複数ファイルの宣言を集約する場合', () => {
    test('各記号表の出現順を保持し、元のファイルの記号表を変更しない', () => {
      const first = {
        ...declarationFixture(),
        aliases: new Set(['common', 'first']),
        autoloads: new Set(['first']),
      };
      const second = {
        ...declarationFixture(),
        aliases: new Set(['second', 'common']),
        globalAliases: new Set(['common']),
      };
      const result = collectDeclarations({ sources: [first, second].values() }).symbols;

      expect([...result.aliases]).toEqual(['common', 'first', 'second']);
      expect([...result.autoloads]).toEqual(['first']);
      expect([...result.globalAliases]).toEqual(['common']);
      expect([...first.aliases]).toEqual(['common', 'first']);
      expect([...second.aliases]).toEqual(['second', 'common']);
    });
  });
});
