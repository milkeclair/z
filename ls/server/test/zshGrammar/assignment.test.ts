import { describe, expect, test } from 'vitest';
import { readAssignmentSyntax } from '../../src/zshGrammar/assignment';

describe('readAssignmentSyntax', () => {
  describe('代入の対象と値の境界を求める場合', () => {
    test('等号が存在しない語は代入構文ではない', () => {
      expect(readAssignmentSyntax('command')).toBeNull();
    });

    test('単純な代入の対象には添字の範囲を持たない', () => {
      const source = 'name+=value';

      expect(readAssignmentSyntax(source)).toEqual({
        operator: '+=',
        target: { name: { start: 0, end: 'name'.length }, subscript: null },
        value: { start: 'name+='.length, end: source.length },
      });
    });

    test('添字の等号は代入演算子として扱わない', () => {
      expect(readAssignmentSyntax('name[1=2]')).toBeNull();
      const source = 'name[1=2]=value';

      expect(readAssignmentSyntax(source)).toMatchObject({
        operator: '=',
        target: {
          name: { start: 0, end: 'name'.length },
          subscript: { start: 'name['.length, end: 'name[1=2'.length },
        },
        value: { start: 'name[1=2]='.length, end: source.length },
      });
    });
  });
});
