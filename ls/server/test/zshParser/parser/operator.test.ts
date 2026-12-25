import { describe, expect, test } from 'vitest';
import { parse, sublistFromItem } from './helper';

describe('Parser.parse', () => {
  describe('演算子を解析する場合', () => {
    test('pipelineはoperatorと後続commandをrestに持つ', () => {
      const sublist = sublistFromItem(parse('foo |& bar | baz\n').ast.body.items[0]);

      expect(sublist.first.first.kind).toBe('simpleCommand');
      expect(sublist.first.rest).toMatchObject([
        { operator: { type: 'pipeErr' } },
        { operator: { type: 'pipe' } },
      ]);
      expect(
        sublist.first.rest.map((continuation) =>
          continuation.command.kind === 'simpleCommand'
            ? continuation.command.syntax.commandName?.value
            : continuation.command.kind,
        ),
      ).toEqual(['bar', 'baz']);
    });

    test('sublistはlogicalOperatorと後続pipelineをrestに持つ', () => {
      const sublist = sublistFromItem(parse('foo && bar || baz\n').ast.body.items[0]);

      expect(sublist.rest).toMatchObject([
        { operator: { type: 'andIf' } },
        { operator: { type: 'orIf' } },
      ]);
      expect(
        sublist.rest.map((continuation) =>
          continuation.pipeline.first.kind === 'simpleCommand'
            ? continuation.pipeline.first.syntax.commandName?.value
            : continuation.pipeline.first.kind,
        ),
      ).toEqual(['bar', 'baz']);
    });

    test('logicalOperator直後の改行は後続pipelineの前で継続として読む', () => {
      const result = parse('foo &&\n  bar ||\n  baz\n');
      const sublist = sublistFromItem(result.ast.body.items[0]);

      expect(result.diagnostics).toEqual([]);
      expect(sublist.rest).toMatchObject([
        { operator: { type: 'andIf' } },
        { operator: { type: 'orIf' } },
      ]);
      expect(
        sublist.rest.map((continuation) =>
          continuation.pipeline.first.kind === 'simpleCommand'
            ? continuation.pipeline.first.syntax.commandName?.value
            : continuation.pipeline.first.kind,
        ),
      ).toEqual(['bar', 'baz']);
    });

    test('pipelineOperator直後の改行は後続commandの前で継続として読む', () => {
      const result = parse('foo |\n  bar |&\n  baz\n');
      const sublist = sublistFromItem(result.ast.body.items[0]);

      expect(result.diagnostics).toEqual([]);
      expect(sublist.first.rest).toMatchObject([
        { operator: { type: 'pipe' } },
        { operator: { type: 'pipeErr' } },
      ]);
      expect(
        sublist.first.rest.map((continuation) =>
          continuation.command.kind === 'simpleCommand'
            ? continuation.command.syntax.commandName?.value
            : continuation.command.kind,
        ),
      ).toEqual(['bar', 'baz']);
    });

    test('pipelineModifierは1つだけ保持する', () => {
      const result = parse('! coproc foo\n');
      const sublist = sublistFromItem(result.ast.body.items[0]);

      expect(sublist.first.modifier?.type).toBe('bang');
      expect(result.diagnostics).toMatchObject([
        {
          kind: 'unexpectedToken',
        },
      ]);
      expect(
        sublist.first.first.kind === 'simpleCommand'
          ? sublist.first.first.syntax.commandName?.value
          : null,
      ).toBe('foo');
    });

    test('timeはpipeline全体のtimingとして保持する', () => {
      const result = parse('time ! echo ok | cat\n');
      const sublist = sublistFromItem(result.ast.body.items[0]);

      expect(result.diagnostics).toEqual([]);
      expect(sublist.first.timing).toMatchObject({
        kind: 'pipelineTiming',
      });
      expect(sublist.first.modifier?.type).toBe('bang');
      expect(
        sublist.first.first.kind === 'simpleCommand'
          ? sublist.first.first.syntax.commandName?.value
          : null,
      ).toBe('echo');
      expect(
        sublist.first.rest.map((continuation) =>
          continuation.command.kind === 'simpleCommand'
            ? continuation.command.syntax.commandName?.value
            : continuation.command.kind,
        ),
      ).toEqual(['cat']);
    });
  });
});
