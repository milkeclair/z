import { describe, expect, test } from 'vitest';
import { classesFromAst } from '../../src/zshHydrator/classes/classesFromAst';
import { classInformationOf } from '../../src/zshHydrator/classes/classInformationOf';
import { classMethodAt } from '../../src/zshHydrator/classMethodAt';
import { hydrateAst } from '../../src/zshHydrator/hydrate';
import { findAll } from '../../src/zshParser/astTraversal/findAll';
import { parseSource } from '../support/parseSource';
import { ClassFixture } from './classFixture';

const { fixture, source } = ClassFixture;

describe('hydrateZshFile', () => {
  describe('ASTと索引の参照を照合する場合', () => {
    test('本体を元の範囲または引数のWordとして保持する', retainMethodBody);
    test('入力ASTへ情報を付加し直しても意味情報を重複させない', rehydrateAst);
    test('未完了と破棄済みのクラスを公開済みのクラスと区別する', distinguishIncompleteClass);
  });
});

function retainMethodBody() {
  const file = fixture();
  const [block, inline] = file.indexes.classes.definitions[0].members.methods;

  expect(block.body.kind).toBe('block');

  if (block.body.kind !== 'block') {
    throw new Error('Expected a block method');
  }

  expect(source.slice(block.body.range.start.offset, block.body.range.end.offset)).toContain(
    '(( ++count ))',
  );
  expect(source.slice(block.body.range.start.offset, block.body.range.end.offset)).not.toContain(
    'z.cls.method.defined',
  );
  expect(inline.body.kind).toBe('inline');

  if (inline.body.kind !== 'inline') {
    throw new Error('Expected an inline method');
  }

  expect(inline.body.value).toBe(inline.source.declaration.syntax.arguments[1]);
  expect(
    classMethodAt({
      classes: file.indexes.classes,
      scope: null,
      offset: source.indexOf('print "$1"'),
    }),
  ).toBe(block);
  expect(
    classMethodAt({
      classes: file.indexes.classes,
      scope: null,
      offset: source.indexOf('z.cls.method.defined'),
    }),
  ).toBeNull();
}

function rehydrateAst() {
  const parsed = parseSource(source, 'x');
  const ast = hydrateAst({ ast: parsed.ast, source });

  expect(findAll(parsed.ast, 'simpleCommand').map(classInformationOf).filter(Boolean)).toEqual([]);
  expect(hydrateAst({ ast, source })).toEqual(ast);
  expect(classesFromAst(ast).definitions).toHaveLength(1);
}

function distinguishIncompleteClass() {
  const incomplete = fixture(
    ['z.cls.draw Open', '  z.cls.method run', '    print "$1"', ''].join('\n'),
  );

  expect(incomplete.indexes.classes.definitions[0]).toMatchObject({
    name: 'Open',
    publication: 'incomplete',
  });
  expect(incomplete.indexes.classes.definitions[0].members.methods[0].body).toMatchObject({
    kind: 'block',
    end: null,
  });
  const aborted = fixture(
    ['z.cls.draw Discarded', '  z.cls.attr count default=0', '  z.cls.abort', ''].join('\n'),
  );

  expect(aborted.indexes.classes.definitions[0]).toMatchObject({
    name: 'Discarded',
    publication: 'aborted',
  });
}
