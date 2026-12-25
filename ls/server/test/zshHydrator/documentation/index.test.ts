import { describe, expect, test } from 'vitest';
import { parseFunctionDocumentation } from '../../../src/zshHydrator/documentation';
import { findAll } from '../../../src/zshParser/astTraversal/findAll';
import { Lexer } from '../../../src/zshParser/lexer';
import { Parser } from '../../../src/zshParser/parser';

function document(source: string) {
  const { tokens } = Lexer.tokenize(source);
  const block = findAll(Parser.parse(tokens).ast, 'functionDefinition')[0].leadingDoc;

  if (!block) {
    throw new Error('documentation block required');
  }

  return { block, result: parseFunctionDocumentation({ block, source }) };
}

describe('parseFunctionDocumentation', () => {
  describe('複数のセクションを読む場合', () => {
    test('例の空行を端だけ取り除き本文と例コメントの順序を保持する', () => {
      const source =
        '# example:\n#\n#   print first\n#\n#   print second\n#\n# return: status\nf() { : }\n';
      const { block, result } = document(source);

      expect(result.documentation.sections.examples[0].text).toBe(
        '  print first\n\n  print second',
      );
      expect(result.documentation.sections.returns?.text).toBe('status');
      expect([...result.exampleComments]).toEqual(
        block.comments.slice(0, 6).map((comment) => comment.range.start.offset),
      );
    });

    test('戻り値とREPLYの後の宣言を優先し引数と説明は出現順に保持する', () => {
      const source =
        '# first\n# second\n# $one: one\n# $two: two\n# REPLY: old\n# REPLY: new\n# return: old\n# return: new\nf() { : }\n';
      const { result } = document(source);

      expect(result.documentation.sections.description).toMatchObject([
        { text: 'first' },
        { text: 'second' },
      ]);
      expect(result.documentation.parameters).toMatchObject([
        { parameter: { description: 'one' } },
        { parameter: { description: 'two' } },
      ]);
      expect(result.documentation.sections.reply?.text).toBe('new');
      expect(result.documentation.sections.returns?.text).toBe('new');
    });
  });
});
