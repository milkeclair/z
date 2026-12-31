import { describe, expect, test } from 'vitest';
import { listItem } from '../../support/listItem';
import { parse } from './helper';

type CompoundKind = 'ifCommand' | 'whileCommand' | 'untilCommand' | 'forCommand';

/** 外側の終端語・後置redirect・次のcommandが別々の構造として保持されることを確認する。 */
function expectNestedCompound(
  source: string,
  expected:
    | { readonly kind: 'ifCommand'; readonly end: 'fi' }
    | { readonly kind: 'whileCommand' | 'untilCommand'; readonly end: 'done' },
): void {
  const result = parse(`${source} >output\necho after\n`);

  expect(result.diagnostics).toEqual([]);
  expect(result.ast.syntax.body.items).toHaveLength(2);
  expect(listItem(result.ast.syntax.body.items[0]).command).toMatchObject({
    kind: expected.kind,
    outerSyntax: {
      raw: `${source} >output`,
      keywords: { close: { start: { offset: source.length - expected.end.length } } },
      postBodyRedirects: [{ operator: '>', target: { raw: 'output' } }],
    },
  });
  expect(listItem(result.ast.syntax.body.items[1]).command).toMatchObject({
    kind: 'simpleCommand',
    syntax: {
      commandName: { value: 'echo' },
      arguments: [{ raw: 'after' }],
    },
  });
}

/** 予約語が引数として現れるだけなら複合構文全体を分断しない。 */
function expectWholeCompound(source: string, kind: CompoundKind): void {
  const result = parse(`${source}\n`);

  expect(result.diagnostics).toEqual([]);
  expect(result.ast.syntax.body.items).toHaveLength(1);
  expect(listItem(result.ast.syntax.body.items[0]).command).toMatchObject({
    kind,
    outerSyntax: { raw: source },
  });
}

describe('Parser.parse', () => {
  describe('入れ子の条件の終端を区別する場合', () => {
    test('二重のif条件を越えて外側のfiまで読む', () => {
      expectNestedCompound('if if true; then true; fi; then true; fi', {
        kind: 'ifCommand',
        end: 'fi',
      });
    });

    test('三重のif条件を越えて外側のfiまで読む', () => {
      expectNestedCompound('if if if true; then true; fi; then true; fi; then true; fi', {
        kind: 'ifCommand',
        end: 'fi',
      });
    });

    test('条件内のwhileを越えて外側のdoneまで読む', () => {
      expectNestedCompound('while while false; do true; done; do true; done', {
        kind: 'whileCommand',
        end: 'done',
      });
    });

    test('条件内のuntilを越えて外側のdoneまで読む', () => {
      expectNestedCompound('until until true; do false; done; do true; done', {
        kind: 'untilCommand',
        end: 'done',
      });
    });
  });

  describe('予約語が引数と変数に現れる場合', () => {
    test('if本体の予約語引数で入れ子を開始しない', () => {
      expectWholeCompound('if true; then echo if fi; fi', 'ifCommand');
    });

    test('while本体の予約語引数で入れ子を開始しない', () => {
      expectWholeCompound('while false; do echo while done; done', 'whileCommand');
    });

    test('until本体の予約語引数で入れ子を開始しない', () => {
      expectWholeCompound('until true; do echo until done; done', 'untilCommand');
    });

    test('ループ変数のwhileを構文の開始にしない', () => {
      expectWholeCompound('for while in one two; do echo done; done', 'forCommand');
    });
  });
});
