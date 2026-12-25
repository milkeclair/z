import { describe, expect, test } from 'vitest';
import { commandFromItem, parse, simpleCommandFromItem, tokensInRange } from './helper';

describe('Parser.parse', () => {
  describe('コメントを解析する場合', () => {
    test('commentはfileに保持しcommandの構造からは除外する', () => {
      const result = parse('# doc\necho foo # inline\n');
      const command = simpleCommandFromItem(result.ast.syntax.body.items[0]);

      expect(result.ast.comments).toMatchObject([{ text: '# doc' }, { text: '# inline' }]);
      expect(command.syntax.commandName?.value).toBe('echo');
      expect(command.syntax.arguments).toMatchObject([{ raw: 'foo' }]);
      expect(tokensInRange(result.tokens, command.range)).toMatchObject([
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
      const command = commandFromItem(result.ast.syntax.body.items[1]);

      expect(command).toMatchObject({
        kind: 'functionDefinition',
        leadingDoc: null,
      });
    });
  });
});
