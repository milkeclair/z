import { describe, expect, test } from 'vitest';
import { sameCallContracts } from '../../src/diagnostics/sameCallContracts';
import { contractFixture } from '../support/contractFixture';
import { projectedFixture } from '../support/projectedFixture';

function targets(annotation: string) {
  const sourceFile = 'fixture.zsh';

  return projectedFixture({
    file: sourceFile,
    content: `# $code${annotation}: commands\nhelper() { : }`,
  }).targets;
}

describe('sameCallContracts', () => {
  describe('コード型の除外値の契約を比較する場合', () => {
    test('同じ除外値なら順序と重複に依存しない', () => {
      const original = targets(" [code | 'one' | 'two']");
      const reordered = targets(" [code | 'two' | 'one' | 'one']");

      expect(sameCallContracts(original, reordered)).toBe(true);
    });

    test('コード型の指定がない場合と除外値のないコード型を区別する', () => {
      expect(sameCallContracts(targets(''), targets(' [code]'))).toBe(false);
    });

    test('除外値が異なれば引数の契約が変化する', () => {
      expect(sameCallContracts(targets(" [code | 'one']"), targets(" [code | 'two']"))).toBe(false);
    });
  });
});

const { fixture, refreshDefinition, messages } = contractFixture();

// 宣言の契約が変われば、未編集の呼び出し元の報告とIDを作り直す。
function expectCallerInvalidation({
  before,
  after,
  caller,
  expected,
}: {
  readonly before: string;
  readonly after: string;
  readonly caller: string;
  readonly expected: { readonly before: readonly string[]; readonly after: readonly string[] };
}): void {
  const project = fixture.prepare(caller, { definitions: before });
  const uri = project.textDocument.uri;
  const previous = project.diagnostics.files.get(uri);

  const next = refreshDefinition({ project, text: after });
  const report = next.diagnostics.files.get(uri);

  expect(previous).toBeDefined();
  expect(report).toBeDefined();
  expect(report).not.toBe(previous);
  expect(report?.resultId).not.toBe(previous?.resultId);
  expect(messages(project, uri)).toEqual(expected.before);
  expect(messages(next, uri)).toEqual(expected.after);
  next.expectFresh();
}

describe('refreshDiagnosticSnapshot', () => {
  describe('引数仕様を変更する場合', () => {
    test('位置番号の変更で呼び出し元を再診断する', () => {
      expectCallerInvalidation({
        before: '# $1: first\ngreet() { print "$1" }\n',
        after: '# $2: second\ngreet() { print "$2" }\n',
        caller: 'greet one\n',
        expected: { before: [], after: ['Missing required argument(s): $2'] },
      });
    });

    test('必須から任意への変更で呼び出し元を再診断する', () => {
      expectCallerInvalidation({
        before: '# $2: second\ngreet() { print "$2" }\n',
        after: '# $2?: second\ngreet() { print "$2" }\n',
        caller: 'greet one\n',
        expected: { before: ['Missing required argument(s): $2'], after: [] },
      });
    });

    test('名前付き引数名の変更で呼び出し元を再診断する', () => {
      expectCallerInvalidation({
        before: '# $option: value\ngreet() { print "$option" }\n',
        after: '# $other: value\ngreet() { print "$other" }\n',
        caller: 'greet option=value\n',
        expected: { before: [], after: ['Missing required named argument: other'] },
      });
    });

    test('引数種類の変更で呼び出し元を再診断する', () => {
      expectCallerInvalidation({
        before: '# $1: first\ngreet() { print "$1" }\n',
        after: '# $option: value\ngreet() { print "$option" }\n',
        caller: 'greet one\n',
        expected: { before: [], after: ['Missing required named argument: option'] },
      });
    });

    test('可変長引数の変更で呼び出し元を再診断する', () => {
      expectCallerInvalidation({
        before: '# $@: all\ngreet() { print "$@" }\n',
        after: '# $*: all\ngreet() { print "$*" }\n',
        caller: 'greet\n',
        expected: { before: [], after: [] },
      });
    });

    test('引数宣言の順序変更で呼び出し元を再診断する', () => {
      expectCallerInvalidation({
        before: '# $1: first\n# $2: second\ngreet() { print "$1" "$2" }\n',
        after: '# $2: second\n# $1: first\ngreet() { print "$1" "$2" }\n',
        caller: 'greet\n',
        expected: {
          before: ['Missing required argument(s): $1, $2'],
          after: ['Missing required argument(s): $2, $1'],
        },
      });
    });
  });
});

describe('refreshDiagnosticSnapshot', () => {
  describe('呼び出せる関数の集合が変わる場合', () => {
    test('関数名の変更で呼び出し元を再診断する', () => {
      expectCallerInvalidation({
        before: 'greet() { : }\n',
        after: 'renamed() { : }\n',
        caller: 'greet\n',
        expected: {
          before: [],
          after: ['greet is not defined in the project or shell environment.'],
        },
      });
    });

    test('関数の追加で呼び出し元を再診断する', () => {
      expectCallerInvalidation({
        before: '',
        after: 'greet() { : }\n',
        caller: 'greet\n',
        expected: {
          before: ['greet is not defined in the project or shell environment.'],
          after: [],
        },
      });
    });

    test('関数の削除で呼び出し元を再診断する', () => {
      expectCallerInvalidation({
        before: 'greet() { : }\n',
        after: '',
        caller: 'greet\n',
        expected: {
          before: [],
          after: ['greet is not defined in the project or shell environment.'],
        },
      });
    });
  });
});
