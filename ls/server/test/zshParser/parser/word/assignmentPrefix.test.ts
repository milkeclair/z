import { describe, expect, test } from 'vitest';
import {
  isAssignmentPrefix,
  readAssignmentSyntax,
} from '../../../../src/zshParser/parser/word/assignmentPrefix';

describe('isAssignmentPrefix', () => {
  describe('後続の値がまだない代入の開始を判別する場合', () => {
    test('末尾で代入演算子が終わる名前だけを受け入れる', () => {
      expect(isAssignmentPrefix('name=')).toBe(true);
      expect(isAssignmentPrefix('name+=')).toBe(true);
      expect(isAssignmentPrefix('name')).toBe(false);
    });

    test('値の末尾が等号でも未完成の代入とみなさない', () => {
      expect(isAssignmentPrefix('name=value=')).toBe(false);
    });
  });
});

describe('readAssignmentSyntax', () => {
  describe('代入の対象と値の境界を求める場合', () => {
    test('等号が存在しない語は代入構文ではない', () => {
      expect(readAssignmentSyntax('command')).toBeNull();
    });

    test('添字の等号は代入演算子として扱わない', () => {
      expect(readAssignmentSyntax('name[1=2]')).toBeNull();
      const source = 'name[1=2]=value';

      expect(readAssignmentSyntax(source)).toMatchObject({
        operator: '=',
        nameEnd: 'name'.length,
        subscriptStart: 'name['.length,
        subscriptEnd: 'name[1=2'.length,
        valueStart: 'name[1=2]='.length,
        valueEnd: source.length,
      });
    });
  });
});
