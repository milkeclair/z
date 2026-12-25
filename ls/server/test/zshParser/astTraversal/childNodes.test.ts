import { describe, expect, test } from 'vitest';
import type { AstNode } from '../../../src/zshParser/ast';
import {
  forEachChild,
  syntaxChildren,
  withRelatedChildren,
} from '../../../src/zshParser/astTraversal/childNodes';
import { parse, simpleCommandFromItem } from '../parser/helper';

describe('childNodes', () => {
  describe('sourceの構文上の子を取得する場合', () => {
    test('意味情報からの関連参照を含めず出現順に列挙する', () => {
      const parsed = parse('source lib.zsh');
      const command = simpleCommandFromItem(parsed.ast.body.items[0]);
      const children = [...syntaxChildren(command)];
      const visited: AstNode[] = [];

      forEachChild(command, (child) => {
        visited.push(child);
      });

      expect(children).toEqual([command.syntax.commandName, command.syntax.arguments[0]]);
      expect(visited).toEqual(children);
    });
  });

  describe('sourceの関連参照も取得する場合', () => {
    test('意味情報の参照先は構文側の引数と同じオブジェクトとして保存する', () => {
      const parsed = parse('source lib.zsh');
      const command = simpleCommandFromItem(parsed.ast.body.items[0]);
      const children = [...withRelatedChildren(command)];

      expect(children).toHaveLength(3);
      expect(children[2]).toBe(children[1]);
    });
  });
});
