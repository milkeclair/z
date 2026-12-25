import { describe, expect, test } from 'vitest';
import {
  relatedChildCursor,
  syntaxChildCursor,
} from '../../../src/zshParser/astTraversal/children';
import { parse, simpleCommandFromItem } from '../parser/helper';

describe('syntaxChildCursor', () => {
  describe('sourceの構文上の子を取得する場合', () => {
    test('意味情報からの関連参照を含めず出現順に取得する', () => {
      const parsed = parse('source lib.zsh');
      const command = simpleCommandFromItem(parsed.ast.body.items[0]);

      const first = syntaxChildCursor(command);
      const second = first?.tail();

      expect(first?.node).toBe(command.syntax.commandName);
      expect(second?.node).toBe(command.syntax.arguments[0]);
      expect(second?.tail()).toBeNull();
    });
  });
});

describe('relatedChildCursor', () => {
  describe('sourceの関連参照も取得する場合', () => {
    test('意味情報の参照先は構文側の引数と同じオブジェクトとして保持する', () => {
      const parsed = parse('source lib.zsh');
      const command = simpleCommandFromItem(parsed.ast.body.items[0]);

      const first = relatedChildCursor(command);
      const second = first?.tail();
      const related = second?.tail();

      expect(first?.node).toBe(command.syntax.commandName);
      expect(second?.node).toBe(command.syntax.arguments[0]);
      expect(related?.node).toBe(second?.node);
      expect(related?.tail()).toBeNull();
    });
  });
});
