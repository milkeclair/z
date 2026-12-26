import { describe, expect, test } from 'vitest';
import { findAliasArgument } from '../../../src/connection/ast/parameterAlias';
import { locate } from '../../../src/zshParser/astTraversal/query';
import { hydrateFixture } from '../../support/hydrateFixture';
import { parameterFixture } from '../../support/parameterFixture';

function aliasAt(body: string) {
  const source = `owner() { ${body} }\n`;
  const offset = source.indexOf('¦');
  const file = hydrateFixture({
    file: 'fixture.zsh',
    content: source.replace('¦', ''),
  });
  const definition = file.indexes.definitions[0];
  const location = locate(file.indexes.query, offset);

  const parameters = [
    parameterFixture({ kind: 'positional', position: 1, description: 'first' }),
    parameterFixture({ kind: 'positional', position: 2, description: 'second' }),
    parameterFixture({ kind: 'named', name: 'option', description: 'named' }),
  ];

  if (location?.kind !== 'syntax') {
    throw new Error('syntax required');
  }

  return findAliasArgument({
    body: definition.syntax.body,
    parameters,
    path: location.path,
    offset,
    name: 'value',
  });
}

describe('findAliasArgument', () => {
  describe('使用箇所に到達する直前の代入を追跡する場合', () => {
    test('同一コマンド内に複数の代入があれば最後の代入を採用する', () => {
      expect(aliasAt('local value=$1 value=$2; print "$val¦ue"')).toMatchObject({
        kind: 'positional',
        position: 2,
      });
    });

    test('カーソルの外側のsubshellで行った代入を採用しない', () => {
      expect(aliasAt('local value=$1; (local value=$2); print "$val¦ue"')).toMatchObject({
        kind: 'positional',
        position: 1,
      });
    });

    test('新たに宣言し直した変数は以前の別名を引き継がない', () => {
      expect(aliasAt('local value=$1; local value; print "$val¦ue"')).toBeNull();
    });

    test('カーソルより後の代入を採用しない', () => {
      expect(aliasAt('local value=$1; print "$val¦ue"; local value=$2')).toMatchObject({
        kind: 'positional',
        position: 1,
      });
    });
  });
});
