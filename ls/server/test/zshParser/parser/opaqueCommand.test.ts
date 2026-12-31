import { describe, expect, test } from 'vitest';
import { listItem } from '../../support/listItem';
import { parse } from './helper';

describe('Parser.parse', () => {
  describe('条件式の終端記号と文字クラスを識別する場合', () => {
    test('置換内部の]]で外側の条件を閉じない', () => {
      const source = '[[ $( [[ -n x ]] && print x ) == x ]]';
      const result = parse(`${source} && print yes`);

      expect(result.diagnostics).toEqual([]);
      expect(listItem(result.ast.syntax.body.items[0]).command).toMatchObject({
        kind: 'opaqueCommand',
        syntax: 'condition',
        outerSyntax: {
          raw: source,
        },
      });
    });

    test('POSIX文字クラスを新しい条件式として扱わない', () => {
      const source = '[[ $char == [[:space:]] ]]';
      const result = parse(`${source}; print done`);

      expect(result.diagnostics).toEqual([]);
      expect(result.ast.syntax.body.items).toHaveLength(2);
      expect(listItem(result.ast.syntax.body.items[0]).command).toMatchObject({
        kind: 'opaqueCommand',
        syntax: 'condition',
        outerSyntax: {
          raw: source,
        },
      });
    });
  });
});

describe('Parser.parse', () => {
  describe('条件コマンドの範囲と診断を取得する場合', () => {
    test('条件コマンドはunknown診断にせずopaqueCommandとして読む', () => {
      const result = parse('[[ -n $value ]] && echo ok\n');
      const command = listItem(result.ast.syntax.body.items[0]).command;

      expect(result.diagnostics).toEqual([]);
      expect(command).toMatchObject({
        kind: 'opaqueCommand',
        syntax: 'condition',
        outerSyntax: {
          raw: '[[ -n $value ]]',
          delimiters: { close: { start: { offset: 13 } } },
        },
      });
    });

    test('条件コマンドは改行を含んで終端まで読む', () => {
      const result = parse('[[ -n $value &&\n  -n $other ]]\n');
      const command = listItem(result.ast.syntax.body.items[0]).command;

      expect(result.diagnostics).toEqual([]);
      expect(result.ast.syntax.body.items).toHaveLength(1);
      expect(command).toMatchObject({
        kind: 'opaqueCommand',
        syntax: 'condition',
        outerSyntax: {
          raw: '[[ -n $value &&\n  -n $other ]]',
          delimiters: { close: { start: { offset: 28 } } },
        },
      });
    });

    test('条件コマンドの終端がない場合は専用diagnosticを返す', () => {
      const result = parse('[[ -n $value\n');
      const command = listItem(result.ast.syntax.body.items[0]).command;

      expect(result.diagnostics).toMatchObject([{ kind: 'missingConditionEnd' }]);
      expect(command).toMatchObject({
        kind: 'opaqueCommand',
        syntax: 'condition',
        outerSyntax: {
          delimiters: { close: null },
        },
      });
    });
  });
});

describe('Parser.parse', () => {
  describe('算術コマンドを解析する場合', () => {
    test('算術コマンドはunknown診断にせずopaqueCommandとして読む', () => {
      const result = parse('(( count++ ))\n');
      const command = listItem(result.ast.syntax.body.items[0]).command;

      expect(result.diagnostics).toEqual([]);
      expect(command).toMatchObject({
        kind: 'opaqueCommand',
        syntax: 'arithmetic',
        outerSyntax: {
          raw: '(( count++ ))',
          delimiters: { close: { start: { offset: 11 } } },
        },
      });
    });

    test('算術コマンドは改行を含んで終端まで読む', () => {
      const result = parse('(( 1 +\n  2 ))\n');
      const command = listItem(result.ast.syntax.body.items[0]).command;

      expect(result.diagnostics).toEqual([]);
      expect(result.ast.syntax.body.items).toHaveLength(1);
      expect(command).toMatchObject({
        kind: 'opaqueCommand',
        syntax: 'arithmetic',
        outerSyntax: {
          raw: '(( 1 +\n  2 ))',
          delimiters: { close: { start: { offset: 11 } } },
        },
      });
    });
  });
});

describe('Parser.parse', () => {
  describe('後置ヒアドキュメントを条件コマンドへ含める場合', () => {
    test('条件の終端記号を越える原文はヒアドキュメントの終端まで保持する', () => {
      const raw = '[[ x ]] <<EOF\nbody\nEOF\n';
      const result = parse(`${raw}print next\n`);

      expect(result.diagnostics).toEqual([]);
      expect(result.ast.syntax.body.items).toHaveLength(2);
      expect(listItem(result.ast.syntax.body.items[0]).command).toMatchObject({
        kind: 'opaqueCommand',
        syntax: 'condition',
        outerSyntax: { raw },
        range: { end: { offset: raw.length } },
      });
      expect(listItem(result.ast.syntax.body.items[1]).command).toMatchObject({
        kind: 'simpleCommand',
        syntax: { commandName: { value: 'print' } },
      });
    });
  });
});
