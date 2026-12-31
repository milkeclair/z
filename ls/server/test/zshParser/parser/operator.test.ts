import { describe, expect, test } from 'vitest';
import { listItem } from '../../support/listItem';
import { parse } from './helper';

describe('Parser.parse', () => {
  describe('パイプラインの接続を読む場合', () => {
    test('pipelineはoperatorと後続commandをrestに持つ', () => {
      const sublist = listItem(parse('foo |& bar | baz\n').ast.syntax.body.items[0]).sublist;

      expect(sublist.first.first.kind).toBe('simpleCommand');
      expect(sublist.first.rest).toMatchObject([
        { operator: { type: 'pipeErr' } },
        { operator: { type: 'pipe' } },
      ]);
      expect(sublist.first.rest).toMatchObject([
        { command: { kind: 'simpleCommand', syntax: { commandName: { value: 'bar' } } } },
        { command: { kind: 'simpleCommand', syntax: { commandName: { value: 'baz' } } } },
      ]);
    });

    test('pipelineOperator直後の改行は後続commandの前で継続として読む', () => {
      const result = parse('foo |\n  bar |&\n  baz\n');
      const sublist = listItem(result.ast.syntax.body.items[0]).sublist;

      expect(result.diagnostics).toEqual([]);
      expect(sublist.first.prefix).toBeNull();
      expect(sublist.first.rest).toMatchObject([
        { operator: { type: 'pipe' } },
        { operator: { type: 'pipeErr' } },
      ]);
      expect(sublist.first.rest).toMatchObject([
        { command: { kind: 'simpleCommand', syntax: { commandName: { value: 'bar' } } } },
        { command: { kind: 'simpleCommand', syntax: { commandName: { value: 'baz' } } } },
      ]);
    });
  });
});

describe('Parser.parse', () => {
  describe('論理演算子による接続を読む場合', () => {
    test('sublistはlogicalOperatorと後続pipelineをrestに持つ', () => {
      const sublist = listItem(parse('foo && bar || baz\n').ast.syntax.body.items[0]).sublist;

      expect(sublist.rest).toMatchObject([
        { operator: { type: 'andIf' } },
        { operator: { type: 'orIf' } },
      ]);
      expect(sublist.rest).toMatchObject([
        {
          pipeline: { first: { kind: 'simpleCommand', syntax: { commandName: { value: 'bar' } } } },
        },
        {
          pipeline: { first: { kind: 'simpleCommand', syntax: { commandName: { value: 'baz' } } } },
        },
      ]);
    });

    test('logicalOperator直後の改行は後続pipelineの前で継続として読む', () => {
      const result = parse('foo &&\n  bar ||\n  baz\n');
      const sublist = listItem(result.ast.syntax.body.items[0]).sublist;

      expect(result.diagnostics).toEqual([]);
      expect(sublist.rest).toMatchObject([
        { operator: { type: 'andIf' } },
        { operator: { type: 'orIf' } },
      ]);
      expect(sublist.rest).toMatchObject([
        {
          pipeline: { first: { kind: 'simpleCommand', syntax: { commandName: { value: 'bar' } } } },
        },
        {
          pipeline: { first: { kind: 'simpleCommand', syntax: { commandName: { value: 'baz' } } } },
        },
      ]);
    });
  });
});

describe('Parser.parse', () => {
  describe('パイプラインの前置構文を読む場合', () => {
    test('pipelineModifierは1つだけ保持する', () => {
      const result = parse('! coproc foo\n');
      const sublist = listItem(result.ast.syntax.body.items[0]).sublist;

      expect(sublist.first.prefix?.modifier?.type).toBe('bang');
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

    test('引用されたtimeはpipelineの計時指定として扱わない', () => {
      const result = parse("'time' echo ok\n");
      const sublist = listItem(result.ast.syntax.body.items[0]).sublist;

      expect(result.diagnostics).toEqual([]);
      expect(sublist.first.prefix).toBeNull();
      expect(sublist.first.first).toMatchObject({
        kind: 'simpleCommand',
        syntax: { commandName: { value: "'time'" } },
      });
    });

    test('timeはpipeline全体のtimingとして保持する', () => {
      const result = parse('time ! echo ok | cat\n');
      const sublist = listItem(result.ast.syntax.body.items[0]).sublist;

      expect(result.diagnostics).toEqual([]);
      expect(sublist.first.prefix?.timing).toMatchObject({
        kind: 'pipelineTiming',
      });
      expect(sublist.first.prefix?.modifier?.type).toBe('bang');
      expect(
        sublist.first.first.kind === 'simpleCommand'
          ? sublist.first.first.syntax.commandName?.value
          : null,
      ).toBe('echo');
      expect(sublist.first.rest).toMatchObject([
        { command: { kind: 'simpleCommand', syntax: { commandName: { value: 'cat' } } } },
      ]);
    });
  });
});
