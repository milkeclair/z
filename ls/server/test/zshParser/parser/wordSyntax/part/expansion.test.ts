import { describe, expect, test } from 'vitest';
import { listItem } from '../../../../support/listItem';
import { parseSource } from '../../../../support/parseSource';
import { wordSpelling } from '../../../../support/wordSpelling';

describe('Parser.parse', () => {
  describe('単語に変数参照を含む場合', () => {
    test('wordは変数参照をpartとして持つ', () => {
      const command = listItem(
        parseSource('echo somevar=$other\n', 'test.zsh').ast.syntax.body.items[0],
      ).simple;
      const word = command.syntax.arguments[0];

      expect(word).toMatchObject({
        kind: 'word',
        raw: 'somevar=$other',
        parts: [
          {
            kind: 'stringLiteral',
            value: 'somevar=',
          },
          {
            kind: 'variableReference',
            name: {
              value: 'other',
            },
          },
        ],
      });
      expect(word.parts[0].range).toEqual({
        start: { offset: 5, line: 0, character: 5 },
        end: { offset: 13, line: 0, character: 13 },
      });
      expect(word.parts[1].range).toEqual({
        start: { offset: 13, line: 0, character: 13 },
        end: { offset: 19, line: 0, character: 19 },
      });
    });
  });
});

describe('Parser.parse', () => {
  describe('ドル記号を引用する場合', () => {
    test('single quoteとbackslashでquotedされた$は変数参照にしない', () => {
      const command = listItem(
        parseSource('echo \'$foo\' \\$bar "$baz"\n', 'test.zsh').ast.syntax.body.items[0],
      ).simple;

      expect(command.syntax.arguments).toMatchObject([
        {
          raw: "'$foo'",
          parts: [{ kind: 'stringLiteral' }],
        },
        {
          raw: '\\$bar',
          parts: [{ kind: 'stringLiteral' }],
        },
        {
          raw: '"$baz"',
          parts: [
            { kind: 'stringLiteral' },
            { kind: 'variableReference' },
            { kind: 'stringLiteral' },
          ],
        },
      ]);
    });
  });
});

describe('Parser.parse', () => {
  describe('位置パラメータと特殊パラメータを読む場合', () => {
    test('位置パラメータと特殊パラメータは展開partとして読む', () => {
      const command = listItem(
        parseSource('echo function_name=$1 "$@" $? $! $$ $# $#args\n', 'test.zsh').ast.syntax.body
          .items[0],
      ).simple;

      expect(command.syntax.arguments).toMatchObject([
        {
          raw: 'function_name=$1',
          parts: [{ kind: 'stringLiteral' }, { kind: 'parameterExpansion' }],
        },
        {
          raw: '"$@"',
          parts: [
            { kind: 'stringLiteral' },
            { kind: 'parameterExpansion' },
            { kind: 'stringLiteral' },
          ],
        },
        {
          raw: '$?',
          parts: [{ kind: 'parameterExpansion' }],
        },
        {
          raw: '$!',
          parts: [{ kind: 'parameterExpansion' }],
        },
        {
          raw: '$$',
          parts: [{ kind: 'parameterExpansion' }],
        },
        {
          raw: '$#',
          parts: [{ kind: 'parameterExpansion' }],
        },
        {
          raw: '$#args',
          parts: [{ kind: 'parameterExpansion' }],
        },
      ]);
    });

    test('配列内の位置パラメータと特殊パラメータもraw全体を表す', () => {
      const command = listItem(
        parseSource('local args=($@) pids=($!)\n', 'test.zsh').ast.syntax.body.items[0],
      ).simple;

      const args = command.syntax.arguments;

      expect(args).toMatchObject([{ raw: 'args=($@)' }, { raw: 'pids=($!)' }]);
      expect(wordSpelling(args[0].parts)).toBe('args=($@)');
      expect(wordSpelling(args[1].parts)).toBe('pids=($!)');
    });
  });
});
