import { describe, expect, test } from 'vitest';
import { childrenOf } from '../../../src/zshParser/astTraversal/children';
import { parseSource } from '../../support/parseSource';
import { requireFirstCommand } from '../../support/requireFirstCommand';

describe('childrenOf', () => {
  describe('sourceの構文上の子を取得する場合', () => {
    test('意味情報からの関連参照を含めず出現順に取得する', () => {
      const parsed = parseSource('source lib.zsh');
      const command = requireFirstCommand(parsed.ast.syntax.body);

      const first = childrenOf(command, 'syntax');
      const second = first?.tail();

      expect(first?.node).toBe(command.syntax.commandName);
      expect(second?.node).toBe(command.syntax.arguments[0]);
      expect(second?.tail()).toBeNull();
    });
  });
  describe('pipelineの構文上の子を取得する場合', () => {
    test('先頭のcommandとoperator・後続commandを出現順に取得する', () => {
      const sublist = parseSource('print a | cat').ast.syntax.body.items[0]?.sublist;

      if (sublist?.kind !== 'sublist') {
        throw new Error('pipeline sublist required');
      }

      const pipeline = sublist.first;

      const first = childrenOf(pipeline, 'syntax');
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
      const file = parseSource('print ok').ast;

      expect(childrenOf(file.syntax.eof, 'syntax')).toBeNull();
    });
  });
});

describe('childrenOf', () => {
  describe('sourceの関連参照も取得する場合', () => {
    test('意味情報の参照先は構文側の引数と同じオブジェクトとして保持する', () => {
      const parsed = parseSource('source lib.zsh');
      const command = requireFirstCommand(parsed.ast.syntax.body);

      const first = childrenOf(command, 'related');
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
      const file = parseSource('# comment\nprint ok').ast;

      const first = childrenOf(file, 'related');
      const second = first?.tail();
      const third = second?.tail();

      expect(first?.node).toBe(file.syntax.body);
      expect(second?.node).toBe(file.syntax.eof);
      expect(third?.node).toBe(file.comments[0]);
      expect(third?.tail()).toBeNull();
    });
  });
});
