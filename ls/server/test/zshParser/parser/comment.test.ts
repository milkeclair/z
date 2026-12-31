import { describe, expect, test } from 'vitest';
import { listItem } from '../../support/listItem';
import { parse } from './helper';

describe('Parser.parse', () => {
  describe('コメントを解析する場合', () => {
    test('commentはfileに保持しcommandの構造からは除外する', () => {
      const result = parse('# doc\necho foo # inline\n');
      const command = listItem(result.ast.syntax.body.items[0]).simple;

      expect(result.ast.comments).toMatchObject([{ text: '# doc' }, { text: '# inline' }]);
      expect(command.syntax.commandName?.value).toBe('echo');
      expect(command.syntax.arguments).toMatchObject([{ raw: 'foo' }]);
      expect(result.tokensInRange(command.range)).toMatchObject([
        { value: 'echo' },
        { value: ' ' },
        { value: 'foo' },
      ]);
      expect(command.range.end).toEqual(command.syntax.arguments[0]?.range.end);
    });

    test('parameter expansion内の#はfileのcommentにしない', () => {
      const result = parse(`local line_count=\${#lines[@]}\nstr=\${str##[[:space:]]##}\n`);

      expect(result.ast.comments).toEqual([]);
    });

    test('inline commentは次の関数のDocBlockにしない', () => {
      const result = parse('echo foo # inline\nfoo() { echo hi }\n');
      const command = listItem(result.ast.syntax.body.items[1]).command;

      expect(command).toMatchObject({
        kind: 'functionDefinition',
        leadingDoc: null,
      });
    });
  });
});
