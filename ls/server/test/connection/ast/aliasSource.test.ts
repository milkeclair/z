import { describe, expect, test } from 'vitest';
import { aliasSource } from '../../../src/connection/ast/aliasSource';
import { hydrateFixture } from '../../support/hydrateFixture';

function sourceOf(content: string) {
  const file = hydrateFixture({ file: 'fixture.zsh', content });
  const sublist = file.analysis.ast.syntax.body.items.at(-1)?.sublist;

  if (sublist?.kind !== 'sublist') {
    throw new Error('declaration list required');
  }

  const tail = sublist.rest.at(-1);
  const command = tail?.pipeline.first ?? sublist.first.first;

  if (command.kind !== 'simpleCommand' || command.semantic.role !== 'declaration') {
    throw new Error('declaration required');
  }

  const assignment = command.semantic.declaration.assignments[0];

  return aliasSource({ assignment, command, sublist: tail ? sublist : undefined });
}

describe('aliasSource', () => {
  describe('代入右辺が引数参照である場合', () => {
    test('引用付き位置引数をそのまま参照していれば引数名を返す', () => {
      expect(sourceOf('local value="$1"')).toBe('1');
    });

    test('z.arg.namedが成功した直後のREPLYは指定された名前を指す', () => {
      expect(sourceOf('z.arg.named option "$@" && local value=$REPLY')).toBe('option');
    });

    test('添字付きの代入は変数全体の引数の別名とみなさない', () => {
      expect(sourceOf('local value[1]=$1')).toBeNull();
    });

    test('別コマンドを経たREPLYや追記代入は引数の別名とみなさない', () => {
      expect(sourceOf('z.arg.named option "$@"; local value=$REPLY')).toBeNull();
      expect(sourceOf('local value+=$1')).toBeNull();
    });
  });
});
