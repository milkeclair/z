import { describe, expect, test } from 'vitest';
import { mapAst } from '../../../src/zshParser/astTraversal/map';
import { parseSource } from '../../support/parseSource';
import { astContractViolations } from './contractViolations';

function parseFixture(source: string) {
  const { ast, tokens } = parseSource(source);

  return { ast, tokens, source };
}

function withFileEnd(
  fixture: ReturnType<typeof parseFixture>,
  end: ReturnType<typeof parseFixture>['ast']['range']['end'],
) {
  const { ast } = fixture;

  return { ...fixture, ast: { ...ast, range: { ...ast.range, end } } };
}

/** 座標を変えずに単語の表記だけを壊す。 */
function withBrokenRaw(fixture: ReturnType<typeof parseFixture>) {
  const ast = mapAst(fixture.ast, {
    transform: { word: (node) => ({ ...node, raw: `${node.raw}broken` }) },
  });

  return { ...fixture, ast };
}

/** 原文と範囲を保ち、単語の構文要素だけを欠落させる。 */
function withoutWordParts(fixture: ReturnType<typeof parseFixture>) {
  const ast = mapAst(fixture.ast, {
    transform: { word: (node) => ({ ...node, parts: [] }) },
  });

  return { ...fixture, ast };
}

describe('astContractViolations', () => {
  describe('単語の構文を検証する場合', () => {
    test('原文と異なるrawを検出する', () => {
      const parsed = parseFixture('echo value');
      const rawBroken = withBrokenRaw(parsed);

      expect(astContractViolations(rawBroken)).toContain('rawRange:word');
    });

    test('単語の構成要素の欠落を検出する', () => {
      const parsed = parseFixture('echo value');
      const partsBroken = withoutWordParts(parsed);

      expect(astContractViolations(partsBroken)).toContain('wordParts');
    });

    test('既知のunsupported構文のunknownも検出する', () => {
      expect(astContractViolations(parseFixture('}'))).toContain('unknown');
    });
  });

  describe('原文の位置と字句の範囲を検証する場合', () => {
    test('原文の終端を越える座標を検出する', () => {
      const parsed = parseFixture('echo value\r\n');
      const broken = withFileEnd(parsed, {
        ...parsed.ast.range.end,
        offset: parsed.source.length + 1,
      });

      expect(astContractViolations(broken)).toContain('nodeRange:file');
    });

    test('字句列の欠落を検出する', () => {
      const parsed = parseFixture('echo value\r\n');

      expect(astContractViolations({ ...parsed, tokens: parsed.tokens.slice(1) })).toContain(
        'tokenCoverage',
      );
    });

    test('正しいCRLFの構文木には違反がない', () => {
      expect(astContractViolations(parseFixture('echo value\r\n'))).toEqual([]);
    });

    test('正しいoffsetでも異なる行番号を検出する', () => {
      const parsed = parseFixture('echo value\r\n');
      const wrongLine = withFileEnd(parsed, { ...parsed.ast.range.end, line: 0 });

      expect(astContractViolations(wrongLine)).toContain('nodeRange:file');
    });

    test('正しいoffsetでも異なる文字位置を検出する', () => {
      const parsed = parseFixture('echo value\r\n');
      const wrongCharacter = withFileEnd(parsed, { ...parsed.ast.range.end, character: 1 });

      expect(astContractViolations(wrongCharacter)).toContain('nodeRange:file');
    });
  });
});
