import { describe, expect, test } from 'vitest';
import { PositionChildren } from '../../../src/zshParser/astTraversal/positionChildren';
import { createQueryContext, locate } from '../../../src/zshParser/astTraversal/query';
import { numberedInputs } from '../../support/numberedInputs';
import { parseSource } from '../../support/parseSource';

describe('PositionChildren', () => {
  describe('開始位置順のリストを索引化する場合', () => {
    test('カーソルの範囲を含む候補に絞る', () => {
      const source = numberedInputs({ prefix: 'echo value', count: 40, suffix: '\n' }).join('');
      const file = parseSource(source).ast;
      const index = PositionChildren.index(file);
      const candidate = PositionChildren.at({
        index,
        node: file.syntax.body,
        offset: source.indexOf('value39'),
      });

      expect(index.has(file.syntax.body)).toBe(true);
      expect(candidate?.node).toBe(file.syntax.body.items.at(-1));
      expect(candidate?.tail()).toBeNull();
      expect(index).toEqual(PositionChildren.index(parseSource(source).ast));
    });

    test('here-documentの長い範囲と後続コマンドの範囲が重なる場合は両者を残す', () => {
      const source =
        'cat <<EOF; [[ -n x ]]\nbody\nEOF\n' +
        numberedInputs({ prefix: 'echo value', count: 40, suffix: '\n' }).join('');
      const file = parseSource(source).ast;
      const index = PositionChildren.index(file);
      const candidate = PositionChildren.at({
        index,
        node: file.syntax.body,
        offset: source.indexOf('-n'),
      });
      const query = createQueryContext(file);

      expect(candidate?.node).toBe(file.syntax.body.items[0]);
      expect(candidate?.tail()?.node).toBe(file.syntax.body.items[1]);
      expect(locate(query, source.indexOf('-n'))).toMatchObject({
        kind: 'syntax',
        node: { kind: 'opaqueCommand' },
      });
      expect(locate(query, source.indexOf('body'))).toMatchObject({
        kind: 'syntax',
        node: { kind: 'hereDocument' },
      });
    });
  });
});

describe('PositionChildren', () => {
  describe('開始位置順でないリストを走査する場合', () => {
    test('項目が開始位置順に並んでいない場合は元の構文順を保つ', () => {
      const source = numberedInputs({ prefix: 'echo value', count: 40, suffix: '\n' }).join('');
      const parsed = parseSource(source).ast;
      const body = { ...parsed.syntax.body, items: parsed.syntax.body.items.toReversed() };
      const file = { ...parsed, syntax: { ...parsed.syntax, body } };
      const index = PositionChildren.index(file);

      const candidate = PositionChildren.at({
        index,
        node: body,
        offset: source.indexOf('value0'),
      });

      expect(index.has(body)).toBe(false);
      expect(candidate?.node).toBe(body.items[0]);
      expect(candidate?.tail()?.node).toBe(body.items[1]);
    });
  });
});
