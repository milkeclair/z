import { describe, expect, test } from 'vitest';
import { collectFileFacts } from '../../src/diagnostics/facts';
import { hydrateFixture } from '../support/hydrateFixture';

type FactDiagnostic = ReturnType<typeof collectFileFacts>['base'][number];

function isUnusedArgument({ code }: Pick<FactDiagnostic, 'code'>): boolean {
  return code === 'unused-argument';
}

describe('collectFileFacts', () => {
  describe('位置引数の参照を調べる場合', () => {
    test('位置パラメータの直接使用を数える', () => {
      const body = 'print "$1"';

      const file = hydrateFixture({
        file: 'arguments.zsh',
        content: `# $1: value\ngreet() { ${body} }\n`,
      });
      const facts = collectFileFacts(file.analysis);

      expect(facts.base).not.toContainEqual(expect.objectContaining({ code: 'unused-argument' }));
    });

    test('波括弧付きの位置パラメータ使用を数える', () => {
      const body = 'print "$' + '{1}"';

      const file = hydrateFixture({
        file: 'arguments.zsh',
        content: `# $1: value\ngreet() { ${body} }\n`,
      });
      const facts = collectFileFacts(file.analysis);

      expect(facts.base).not.toContainEqual(expect.objectContaining({ code: 'unused-argument' }));
    });

    test('ローカル変数へ渡した位置パラメータ使用を数える', () => {
      const body = 'local value="$1"; print "$value"';

      const file = hydrateFixture({
        file: 'arguments.zsh',
        content: `# $1: value\ngreet() { ${body} }\n`,
      });
      const facts = collectFileFacts(file.analysis);

      expect(facts.base).not.toContainEqual(expect.objectContaining({ code: 'unused-argument' }));
    });
  });
});

describe('collectFileFacts', () => {
  describe('引用やコメントの位置引数を調べる場合', () => {
    test('単引用内の位置パラメータを使用に数えない', () => {
      const body = "print '$1'";

      const file = hydrateFixture({
        file: 'arguments.zsh',
        content: `# $1: value\ngreet() { ${body} }\n`,
      });
      const facts = collectFileFacts(file.analysis);

      expect(facts.base.filter(isUnusedArgument)).toMatchObject([
        {
          range: { start: { line: 0, character: 2 }, end: { line: 0, character: 4 } },
        },
      ]);
    });

    test('コメント内の位置パラメータを使用に数えない', () => {
      const body = '# $1\n:';

      const file = hydrateFixture({
        file: 'arguments.zsh',
        content: `# $1: value\ngreet() { ${body} }\n`,
      });
      const facts = collectFileFacts(file.analysis);

      expect(facts.base.filter(isUnusedArgument)).toMatchObject([
        {
          range: { start: { line: 0, character: 2 }, end: { line: 0, character: 4 } },
        },
      ]);
    });
  });
});

describe('collectFileFacts', () => {
  describe('位置引数の関数スコープを調べる場合', () => {
    test('入れ子の関数の位置パラメータを外側へ数えない', () => {
      const body = 'nested() { print "$1" }';

      const file = hydrateFixture({
        file: 'arguments.zsh',
        content: `# $1: value\ngreet() { ${body} }\n`,
      });
      const facts = collectFileFacts(file.analysis);

      expect(facts.base.filter(isUnusedArgument)).toMatchObject([
        {
          range: { start: { line: 0, character: 2 }, end: { line: 0, character: 4 } },
        },
      ]);
    });

    test('入れ子の関数の終了後に外側の引数使用を再開する', () => {
      const file = hydrateFixture({
        file: 'arguments.zsh',
        content:
          '# $1: outer\nouter() {\n  # $1: inner\n  inner() { : }\n  print "$1"\n}\n# $1: next\nnext() { : }\n',
      });
      const facts = collectFileFacts(file.analysis);
      const unused = facts.base.filter(isUnusedArgument);

      expect(unused).toMatchObject([
        { range: { start: { line: 2 } } },
        { range: { start: { line: 6 } } },
      ]);
    });

    test('入れ子の終了順ではなく関数の開始順で未使用診断を返す', () => {
      const file = hydrateFixture({
        file: 'arguments.zsh',
        content:
          '# $1: outer\nouter() {\n  # $1: inner\n  inner() { : }\n  :\n}\n# $1: next\nnext() { : }\n',
      });
      const facts = collectFileFacts(file.analysis);
      const unused = facts.base.filter(isUnusedArgument);

      expect(unused).toMatchObject([
        { range: { start: { line: 0 } } },
        { range: { start: { line: 2 } } },
        { range: { start: { line: 6 } } },
      ]);
    });

    test('関数終了後の位置引数は終了した関数へ数えない', () => {
      const file = hydrateFixture({
        file: 'arguments.zsh',
        content: '# $1: value\nouter() { : }\nprint "$1"\n',
      });
      const facts = collectFileFacts(file.analysis);
      const unused = facts.base.filter(isUnusedArgument);

      expect(unused).toHaveLength(1);
      expect(unused[0].range.start.line).toBe(0);
    });
  });
});

describe('collectFileFacts', () => {
  describe('全位置引数の利用を調べる場合', () => {
    test('全位置引数を転送する場合は未使用の判定を保留する', () => {
      const body = 'print "$@"';

      const file = hydrateFixture({
        file: 'arguments.zsh',
        content: `# $1: value\n# $2: other\ngreet() { ${body} }\n`,
      });
      const facts = collectFileFacts(file.analysis);

      expect(facts.base).not.toContainEqual(expect.objectContaining({ code: 'unused-argument' }));
    });

    test('全位置引数を結合する場合は未使用の判定を保留する', () => {
      const body = 'print "$*"';

      const file = hydrateFixture({
        file: 'arguments.zsh',
        content: `# $1: value\n# $2: other\ngreet() { ${body} }\n`,
      });
      const facts = collectFileFacts(file.analysis);

      expect(facts.base).not.toContainEqual(expect.objectContaining({ code: 'unused-argument' }));
    });
  });
});

describe('collectFileFacts', () => {
  describe('複雑な構文で判定を保留する場合', () => {
    test('条件式内の位置パラメータは判定を保留する', () => {
      const body = '[[ "$1" = x ]]';

      const file = hydrateFixture({
        file: 'arguments.zsh',
        content: `# $1: value\n# $2: other\ngreet() { ${body} }\n`,
      });
      const facts = collectFileFacts(file.analysis);

      expect(facts.base).not.toContainEqual(expect.objectContaining({ code: 'unused-argument' }));
    });

    test('複雑なパラメータ展開は判定を保留する', () => {
      const body = 'print "$' + '{1:-default}"';

      const file = hydrateFixture({
        file: 'arguments.zsh',
        content: `# $1: value\n# $2: other\ngreet() { ${body} }\n`,
      });
      const facts = collectFileFacts(file.analysis);

      expect(facts.base).not.toContainEqual(expect.objectContaining({ code: 'unused-argument' }));
    });

    test('展開するヒアドキュメント内の参照は判定を保留する', () => {
      const body = 'print <<END\n$1\nEND\n';

      const file = hydrateFixture({
        file: 'arguments.zsh',
        content: `# $1: value\n# $2: other\ngreet() { ${body} }\n`,
      });
      const facts = collectFileFacts(file.analysis);

      expect(facts.base).not.toContainEqual(expect.objectContaining({ code: 'unused-argument' }));
    });
  });
});

describe('collectFileFacts', () => {
  describe('名前付き引数の使用状況を調べる場合', () => {
    test('名前付き引数の変数参照を使用として数える', () => {
      const body = 'print "$option"';
      const file = hydrateFixture({
        file: 'arguments.zsh',
        content: `# $option: value\ngreet() { ${body} }\n`,
      });

      const facts = collectFileFacts(file.analysis);

      expect(facts.base).not.toContainEqual(expect.objectContaining({ code: 'unused-argument' }));
    });

    test('z.arg.namedでの引数取得を使用として数える', () => {
      const body = 'z.arg.named option "$@"';
      const file = hydrateFixture({
        file: 'arguments.zsh',
        content: `# $option: value\ngreet() { ${body} }\n`,
      });

      const facts = collectFileFacts(file.analysis);

      expect(facts.base).not.toContainEqual(expect.objectContaining({ code: 'unused-argument' }));
    });

    test('named hashの要素参照を使用として数える', () => {
      const body = 'print "$args[option]"';
      const file = hydrateFixture({
        file: 'arguments.zsh',
        content: `# $option: value\ngreet() { ${body} }\n`,
      });

      const facts = collectFileFacts(file.analysis);

      expect(facts.base).not.toContainEqual(expect.objectContaining({ code: 'unused-argument' }));
    });

    test('波括弧付きのnamed hash参照を使用として数える', () => {
      const body = 'print "$' + '{args[option]}"';
      const file = hydrateFixture({
        file: 'arguments.zsh',
        content: `# $option: value\ngreet() { ${body} }\n`,
      });

      const facts = collectFileFacts(file.analysis);

      expect(facts.base).not.toContainEqual(expect.objectContaining({ code: 'unused-argument' }));
    });

    test('名前と同じ文字列を表示しても引数の使用とはみなさない', () => {
      const file = hydrateFixture({
        file: 'arguments.zsh',
        content: '# $option: value\ngreet() { print option }\n',
      });

      const facts = collectFileFacts(file.analysis);

      expect(facts.base.filter(isUnusedArgument)).toHaveLength(1);
    });
  });
});
