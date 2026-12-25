import { describe, expect, test } from 'vitest';
import { hydrationPlan } from '../../src/zshHydrator/hydrationPlan';
import { findAll } from '../../src/zshParser/astTraversal/findAll';
import { Lexer } from '../../src/zshParser/lexer';
import { Parser } from '../../src/zshParser/parser';
import { commentContaining } from './commentFixture';

describe('hydrationPlan', () => {
  describe('関数文書と制御コメントが混在する場合', () => {
    test('使用例の制御コメントを除き、関数の位置索引を原文順にする', () => {
      const source = [
        '# first documentation',
        '# example:',
        '# zls: ignore example',
        'first() { : }',
        '# zls: ignore real',
        'print done',
        '# second documentation',
        'second() { : }',
        'undocumented() { : }',
        '',
      ].join('\n');
      const { ast } = Parser.parse(Lexer.tokenize(source).tokens);
      const definitions = findAll(ast, 'functionDefinition');
      const plan = hydrationPlan({
        comments: ast.comments,
        source,
        options: {},
        definitions: definitions.toReversed(),
      });

      expect(plan.functionOffsets).toEqual([
        definitions[0].range.start.offset,
        definitions[1].range.start.offset,
      ]);
      expect(plan.documentationByOffset.size).toBe(2);
      const example = commentContaining(ast.comments, 'ignore example');
      const real = commentContaining(ast.comments, 'ignore real');

      if (!example || !real) {
        throw new Error('制御コメントが必要です');
      }

      expect(plan.controlByOffset.has(example.range.start.offset)).toBe(false);
      expect(plan.controlByOffset.get(real.range.start.offset)?.directives).toMatchObject([
        { invocation: { command: 'ignore', arguments: [{ value: 'real' }] } },
      ]);
    });
  });
});
