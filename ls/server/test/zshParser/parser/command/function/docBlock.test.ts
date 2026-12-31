import { describe, expect, test } from 'vitest';
import { listItem } from '../../../../support/listItem';
import { parseSource } from '../../../../support/parseSource';

describe('Parser.parse', () => {
  describe('関数宣言と同じ行のコメントを扱う場合', () => {
    test('関数定義後のinline commentはfunctionDefinitionのrangeに含めない', () => {
      const source = 'foo() { echo hi } # zls: ignore\n';
      const result = parseSource(source, 'test.zsh');
      const command = listItem(result.ast.syntax.body.items[0]).command;

      expect(result.diagnostics).toEqual([]);
      expect(result.ast.comments).toMatchObject([{ text: '# zls: ignore' }]);
      expect(command).toMatchObject({
        kind: 'functionDefinition',
        range: {
          end: {
            offset: 'foo() { echo hi }'.length,
          },
        },
        leadingDoc: null,
      });
    });
  });
});

describe('Parser.parse', () => {
  describe('関数直前のドキュメントを関連付ける場合', () => {
    test('関数直前の連続commentはDocBlockとして接続する', () => {
      const command = listItem(
        parseSource('# one\n# two\nfoo() { echo hi }\n', 'test.zsh').ast.syntax.body.items[0],
      ).command;

      expect(command).toMatchObject({
        kind: 'functionDefinition',
        leadingDoc: {
          kind: 'docBlock',
          comments: [
            {
              text: '# one',
            },
            {
              text: '# two',
            },
          ],
        },
      });
    });

    test('コマンド末尾のcommentを含めずインデントされた直前の行を順に接続する', () => {
      const source = 'echo hi # independent\n  # first\n  # second\nfoo() { : }\n';
      const result = parseSource(source, 'test.zsh');
      const command = listItem(result.ast.syntax.body.items[1]).command;

      expect(command).toMatchObject({
        leadingDoc: {
          comments: [{ text: '# first' }, { text: '# second' }],
          range: {
            start: { offset: source.indexOf('# first') },
            end: { offset: source.indexOf('# second') + '# second'.length },
          },
        },
      });
    });

    test('空行を挟んだcommentはDocBlockにしない', () => {
      const command = listItem(
        parseSource('# one\n\nfoo() { echo hi }\n', 'test.zsh').ast.syntax.body.items[0],
      ).command;

      expect(command).toMatchObject({
        kind: 'functionDefinition',
        leadingDoc: null,
      });
    });
  });
});
