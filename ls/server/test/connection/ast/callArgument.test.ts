import { describe, expect, test } from 'vitest';
import { CallArgument } from '../../../src/connection/ast/callArgument';
import { hydrateFixture } from '../../support/hydrateFixture';
import { parameterFixture } from '../../support/parameterFixture';
import { requireFirstCommand } from '../../support/requireFirstCommand';

function siteAt(source: string) {
  const offset = source.indexOf('¦');
  const file = hydrateFixture({
    file: 'fixture.zsh',
    content: source.replace('¦', ''),
  });

  return CallArgument.siteAt(requireFirstCommand(file.analysis.ast.syntax.body), offset);
}

describe('CallArgument.active', () => {
  describe('呼び出し位置から文書化された引数を選ぶ場合', () => {
    const first = parameterFixture({
      kind: 'positional',
      position: 1,
      description: 'first',
    });
    const option = parameterFixture({
      kind: 'named',
      name: 'option',
      description: 'named',
    });
    const rest = parameterFixture({
      kind: 'rest',
      name: '@',
      optional: true,
      description: 'rest',
    });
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
