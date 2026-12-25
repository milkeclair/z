import { describe, expect, test } from 'vitest';
import { CallArgument } from '../../../src/connection/ast/callArgument';
import type { FunctionParameter } from '../../../src/zshHydrator';
import { findAll } from '../../../src/zshParser/astTraversal/findAll';
import { hydrateFixture } from '../../support/hydrateFixture';

function siteAt(source: string) {
  const offset = source.indexOf('¦');
  const file = hydrateFixture({
    file: 'fixture.zsh',
    content: source.replace('¦', ''),
  });

  return CallArgument.siteAt(findAll(file.analysis.ast, 'simpleCommand')[0], offset);
}

describe('CallArgument.active', () => {
  describe('呼び出し位置から文書化された引数を選ぶ場合', () => {
    const first: FunctionParameter = {
      kind: 'positional',
      position: 1,
      optional: false,
      description: 'first',
      code: null,
    };
    const option: FunctionParameter = {
      kind: 'named',
      name: 'option',
      optional: false,
      description: 'named',
      code: null,
    };
    const rest: FunctionParameter = {
      kind: 'rest',
      name: '@',
      optional: true,
      description: 'rest',
      code: null,
    };
    const parameters = [first, option, rest];

    test('名前付き引数内では対応する名前付き引数を選ぶ', () => {
      const site = siteAt('greet option=va¦lue');

      expect(CallArgument.active(parameters, site)).toMatchObject({ argument: option, index: 1 });
    });

    test('既に入力した名前付き引数を位置引数として数えない', () => {
      const site = siteAt('greet option=value fi¦rst');

      expect(CallArgument.active(parameters, site)).toMatchObject({ argument: first, index: 0 });
    });

    test('位置引数を使い切った場合は可変長引数を選ぶ', () => {
      const site = siteAt('greet first se¦cond');

      expect(CallArgument.active(parameters, site)?.argument).toBe(rest);
    });

    test('コマンド名内では引数を選ばない', () => {
      expect(CallArgument.active(parameters, siteAt('gre¦et'))).toBeNull();
    });
  });
});

describe('CallArgument.siteAt', () => {
  describe('カーソルを現在の引数へ対応付ける場合', () => {
    test('単語の終端を含む', () => {
      const site = siteAt('greet first¦ second');
      expect(site.current?.raw).toBe('first');
    });

    test('引数間の空白では引数を選ばない', () => {
      const site = siteAt('greet first  ¦ second');
      expect(site.current).toBeNull();
    });
  });
});
