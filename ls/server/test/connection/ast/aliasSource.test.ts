import { describe, expect, test } from 'vitest';
import { aliasSource } from '../../../src/connection/ast/aliasSource';
import { createZshFileHydration } from '../../../src/zshHydrator';
import { findAll } from '../../../src/zshParser/astTraversal/findAll';

function sourceOf(content: string) {
  const file = createZshFileHydration({ file: 'fixture.zsh', sourceFile: 'fixture.zsh', content });
  const command = findAll(file.analysis.ast, 'simpleCommand').at(-1);

  if (command?.semantic.role !== 'declaration') {
    throw new Error('declaration required');
  }

  const assignment = command.semantic.declaration.assignments[0];
  const sublist = findAll(file.analysis.ast, 'sublist').find((node) =>
    node.rest.some((rest) => rest.pipeline.first === command),
  );

  return aliasSource({ assignment, command, sublist });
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
