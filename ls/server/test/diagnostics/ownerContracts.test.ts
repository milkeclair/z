import { describe, expect, test } from 'vitest';
import { ClassFixture } from './classFixture';
import { diagnosticPosition } from './diagnosticPosition';

const { counterClass, fixture, ownershipApi } = ClassFixture;

describe('validateTextDocument', () => {
  describe('所有権の移動と更新契約を診断する場合', () => {
    test('所有権引数で指定した変数を呼び出し元で移動済みにする', consumeOwner);
    test('所有権を移さずに戻る経路を関数の宣言に報告する', requireOwnerTransfer);
    test('条件付きで所有権を渡した後の使用を報告する', reportConditionalTransfer);
    test.each(['"target=$ref"', 'target="$ref"', `target=\${ref}`])(
      'readの引数をwriteが必要な通常関数の名前付き引数 %s へ渡すと報告する',
      (argument) => {
        const scenario = fixture(
          [
            '# $target [Counter<write>]: 更新対象',
            'update_count() { z.arg.named target "$@" && local ref=$REPLY; $ref.count.set 1; }',
            '# $1 [Counter<read>]: 読み取り対象のインスタンス',
            'read_count() { local -r ref=$1; update_count ' + argument + '; }',
            '',
          ].join('\n'),
          ownershipApi + counterClass,
        );

        expect(scenario.items.map(diagnosticPosition)).toEqual([
          { code: 'class-argument-type', line: 3 },
        ]);
      },
    );
  });
});

function consumeOwner() {
  const consumer = [
    '# $from [Counter<owner>]: 受け取る所有変数',
    'consume_counter() {',
    '  z.arg.named from "$@" && local owner_name=$REPLY',
    '  local received=""',
    '  z.cls.owner.move "from=$owner_name" to=received',
    '}',
    '',
  ].join('\n');
  const scenario = fixture(
    [
      'typeset counter',
      'z.cls.new Counter counter',
      'consume_counter from=counter',
      '$counter.count.get',
      '',
    ].join('\n'),
    ownershipApi + counterClass + consumer,
  );

  expect(scenario.items.map(diagnosticPosition)).toEqual([
    { code: 'class-reference-moved', line: 3 },
  ]);
  expect(
    scenario.diagnostics.files.get(scenario.definitionUri)?.items.map((item) => item.code),
  ).not.toContain('class-owner-contract');
}

function requireOwnerTransfer() {
  const consumer = [
    '# $1 [Counter<owner>]: 受け取る所有変数',
    'consume_counter() {',
    '  local received=""',
    '  if [[ -n "$condition" ]]; then',
    '    return',
    '  fi',
    '  z.cls.owner.move "from=$1" to=received',
    '}',
    '',
  ].join('\n');
  const scenario = fixture('', ownershipApi + counterClass + consumer);
  expect(
    scenario.diagnostics.files.get(scenario.definitionUri)?.items.map((item) => item.code),
  ).toContain('class-owner-contract');
}

function reportConditionalTransfer() {
  const consumer = [
    '# $1 [Counter<owner>]: 引数の所有変数',
    'consume_counter() {',
    '  local received=""',
    '  z.cls.owner.move "from=$1" to=received',
    '}',
    '',
  ].join('\n');
  const scenario = fixture(
    [
      'typeset counter',
      'z.cls.new Counter counter',
      'if [[ -n "$condition" ]]; then',
      '  consume_counter counter',
      'else',
      '  $counter.count.get',
      'fi',
      '$counter.count.get',
      '',
    ].join('\n'),
    ownershipApi + counterClass + consumer,
  );
  expect(scenario.items.map(diagnosticPosition)).toEqual([
    { code: 'class-reference-moved', line: 7 },
  ]);
  expect(scenario.items[0]?.message).toContain('may have moved');
}
