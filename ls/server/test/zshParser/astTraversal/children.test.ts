import { describe, expect, test } from 'vitest';
import {
  relatedChildCursor,
  syntaxChildCursor,
} from '../../../src/zshParser/astTraversal/children';
import { parse, simpleCommandFromItem, sublistFromItem } from '../parser/helper';

describe('syntaxChildCursor', () => {
  describe('sourceの構文上の子を取得する場合', () => {
    test('意味情報からの関連参照を含めず出現順に取得する', () => {
      const parsed = parse('source lib.zsh');
      const command = simpleCommandFromItem(parsed.ast.syntax.body.items[0]);

      const first = syntaxChildCursor(command);
      const second = first?.tail();

      expect(first?.node).toBe(command.syntax.commandName);
      expect(second?.node).toBe(command.syntax.arguments[0]);
      expect(second?.tail()).toBeNull();
    });
  });
  describe('pipelineの構文上の子を取得する場合', () => {
    test('先頭のcommandとoperator・後続commandを出現順に取得する', () => {
      const pipeline = sublistFromItem(parse('print a | cat').ast.syntax.body.items[0]).first;

      const first = syntaxChildCursor(pipeline);
      const second = first?.tail();
      const third = second?.tail();

      expect(first?.node).toBe(pipeline.first);
      expect(second?.node).toBe(pipeline.rest[0].operator);
      expect(third?.node).toBe(pipeline.rest[0].command);
      expect(third?.tail()).toBeNull();
    });
  });

  describe('子を持たないノードの場合', () => {
    test('EOFでは構文上の子を返さない', () => {
      const file = parse('print ok').ast;

      expect(syntaxChildCursor(file.syntax.eof)).toBeNull();
    });
  });
});

describe('relatedChildCursor', () => {
  describe('sourceの関連参照も取得する場合', () => {
    test('意味情報の参照先は構文側の引数と同じオブジェクトとして保持する', () => {
      const parsed = parse('source lib.zsh');
      const command = simpleCommandFromItem(parsed.ast.syntax.body.items[0]);

      const first = relatedChildCursor(command);
      const second = first?.tail();
      const related = second?.tail();

      expect(first?.node).toBe(command.syntax.commandName);
      expect(second?.node).toBe(command.syntax.arguments[0]);
      expect(related?.node).toBe(second?.node);
      expect(related?.tail()).toBeNull();
    });
  });
  describe('文書の関連参照を取得する場合', () => {
    test('文書の構文上の子に続いてコメントを返す', () => {
      const file = parse('# comment\nprint ok').ast;

      const first = relatedChildCursor(file);
      const second = first?.tail();
      const third = second?.tail();

      expect(first?.node).toBe(file.syntax.body);
      expect(second?.node).toBe(file.syntax.eof);
      expect(third?.node).toBe(file.comments[0]);
      expect(third?.tail()).toBeNull();
    });
  });
});
