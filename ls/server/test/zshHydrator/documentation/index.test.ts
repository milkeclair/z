import { describe, expect, test } from 'vitest';
import { parseFunctionDocumentation } from '../../../src/zshHydrator/documentation';
import { parseSource } from '../../support/parseSource';

function document(source: string) {
  const sublist = parseSource(source).ast.syntax.body.items[0]?.sublist;

  if (sublist?.kind !== 'sublist') {
    throw new Error('function declaration required');
  }

  const definition = sublist.first.first;

  if (definition.kind !== 'functionDefinition' || !definition.leadingDoc) {
    throw new Error('documentation block required');
  }

  return parseFunctionDocumentation({ comments: definition.leadingDoc.comments, source });
}

describe('parseFunctionDocumentation', () => {
  describe('複数のセクションを読む場合', () => {
    test('例の空行を端だけ取り除き本文と例コメントの順序を保持する', () => {
      const exampleLines = ['# example:', '#', '#   print first', '#', '#   print second', '#'];
      const source = `${exampleLines.join('\n')}\n# return: status\nf() { : }\n`;
      const result = document(source);

      expect(result.documentation.sections.examples[0].text).toBe(
        '  print first\n\n  print second',
      );
      expect(result.documentation.sections.returns?.text).toBe('status');
      const commentOffsets: number[] = [];

      for (const [index] of exampleLines.entries()) {
        commentOffsets.push(index === 0 ? 0 : exampleLines.slice(0, index).join('\n').length + 1);
      }

      expect([...result.exampleComments]).toEqual(commentOffsets);
    });

    test('戻り値とREPLYの後の宣言を優先し引数と説明は出現順に保持する', () => {
      const source =
        '# first\n# second\n# $one: one\n# $two: two\n# REPLY: old\n# REPLY: new\n# return: old\n# return: new\nf() { : }\n';
      const result = document(source);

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
