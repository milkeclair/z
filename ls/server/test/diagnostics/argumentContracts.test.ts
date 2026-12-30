import { describe, expect, test } from 'vitest';
import { ClassFixture } from './classFixture';

const { counterClass, fixture, ownershipApi } = ClassFixture;

describe('validateTextDocument', () => {
  describe('所有権の移動と更新契約を診断する場合', () => {
    test('個数不明の展開以降は名前付きのクラス引数だけを診断する', checkUncertainArguments);
    test(
      'クラス引数に型エラーがあっても同じ呼び出しのコード引数を解析する',
      retainEmbeddedDiagnostics,
    );
    test('すべての分岐で所有権を移す関数の契約を受理する', acceptExhaustiveTransfer);
    test('移動した分岐からreturnする場合は合流後の所有参照を有効に保つ', excludeReturningBranch);
  });
});

function checkUncertainArguments() {
  const source = [
    '# $1 [Counter<read>]: 読み取り対象のインスタンス',
    'caller() {',
    '  local -r ref=$1',
    '  update "$@" not_a_reference',
    '  update "$@" target="$ref"',
    '}',
    '',
  ].join('\n');
  const definitions = [
    '# $2 [Counter<write>]: 位置引数で受け取るインスタンス',
    '# $target? [Counter<write>]: 名前付き引数で受け取るインスタンス',
    'update() { : "$@"; }',
    '',
  ].join('\n');

  const scenario = fixture(source, definitions);

  expect(scenario.items).toMatchObject([
    { code: 'class-argument-type', range: { start: { line: 4 } } },
  ]);
}

function retainEmbeddedDiagnostics() {
  const source = "mixed nope 'missing_inline_command'\n";
  const definitions = [
    '# $1 [Counter<read>]: 読み取り対象のインスタンス',
    '# $2 [code]: 実行するコマンド',
    'mixed() { : "$@"; }',
    '',
  ].join('\n');

  const scenario = fixture(source, definitions);

  expect(scenario.diagnostics.files.get(scenario.document.uri)?.codePrograms).toHaveLength(1);
  expect(scenario.items).toMatchObject([
    { code: 'class-argument-type', range: { start: { character: 0 } } },
    {
      code: 'undefined-command',
      range: { start: { character: source.indexOf('missing_inline_command') } },
    },
  ]);
}

function acceptExhaustiveTransfer() {
  const scenario = fixture(
    [
      '# $1 [Counter<owner>]: 受け取る所有変数',
      'consume_counter() {',
      '  local received=""',
      '  if [[ -n "$condition" ]]; then',
      '    z.cls.owner.move "from=$1" to=received',
      '  else',
      '    z.cls.owner.move "from=$1" to=received',
      '  fi',
      '}',
      '',
    ].join('\n'),
    ownershipApi + counterClass,
  );
  expect(scenario.items.map(({ code }) => code)).not.toContain('class-owner-contract');
}

function excludeReturningBranch() {
  const scenario = fixture(
    [
      '# $1 [Counter<owner>]: 受け取る所有変数',
      'consume_counter() { local received=""; z.cls.owner.move "from=$1" to=received; }',
      'run() {',
      '  local counter=""',
      '  z.cls.new Counter counter',
      '  if [[ -n "$condition" ]]; then',
      '    consume_counter counter',
      '    return',
      '  fi',
      '  $counter.count.get',
      '}',
      '',
    ].join('\n'),
    ownershipApi + counterClass,
  );
  expect(scenario.items).toEqual([]);
}
