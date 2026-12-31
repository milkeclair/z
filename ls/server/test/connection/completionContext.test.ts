import { describe, expect, test } from 'vitest';
import { cursorAt } from '../../src/connection/ast/cursor';
import { completionAtCursor } from '../../src/connection/completionContext';
import { providerSession } from '../server/providerSession';
import { cursorFixture } from '../support/cursorFixture';

function context(marked: string) {
  const request = cursorFixture(marked, 'file:///sample.zsh');
  const cursor = cursorAt(request);

  if (!cursor) {
    throw new Error('cursor required');
  }

  return completionAtCursor(cursor, request.document.positionAt(request.offset));
}

describe('completionAtCursor', () => {
  describe('コマンド名の補完が可能か判断する場合', () => {
    test('静的なコマンド名の途中では接頭辞を返す', () => {
      expect(context('gre¦et')).toMatchObject({ prefix: 'gre' });
    });

    test('通常引数やcommand修飾子を用いた呼び出しでは補完しない', () => {
      expect(context('print gre¦et')).toBeNull();
      expect(context('command gre¦et')).toBeNull();
    });

    test('パイプの後ろでは新しいコマンド名の補完を可能にする', () => {
      expect(context('print value | ¦')).toMatchObject({ prefix: '' });
    });
  });
});

const open = providerSession();

// 引用符の有無にかかわらず、編集中の単語全体を同じ候補で置き換える。
async function expectGreetReplacement(source: string): Promise<void> {
  const result = await (await open(source)).completion.items();

  expect(result).toHaveLength(1);
  expect(Array.isArray(result) ? result[0] : result?.items[0]).toMatchObject({
    label: 'greet',
    textEdit: {
      range: {
        start: { line: 0, character: 0 },
        end: { line: 0, character: source.length - 1 },
      },
      newText: 'greet',
    },
  });
}

// コマンドを入力できる位置で、既知の関数を候補として提示する。
async function expectGreetCandidate(source: string): Promise<void> {
  const request = await open(source);

  const completion = await request.completion.items();

  expect(completion).toContainEqual(expect.objectContaining({ label: 'greet' }));
}

// コマンドとして解釈しない場所には関数候補を提示しない。
async function expectNoCandidates(source: string): Promise<void> {
  const request = await open(source);

  const completion = await request.completion.items();

  expect(completion).toEqual([]);
}

describe('zCompletion', () => {
  describe('編集中のコマンド名を置き換える場合', () => {
    test('引用のないコマンド名全体を置き換える', () => expectGreetReplacement('gr¦eet'));

    test('二重引用されたコマンド名全体を置き換える', () => expectGreetReplacement('"gr¦eet"'));

    test('単引用されたコマンド名全体を置き換える', () => expectGreetReplacement("'gr¦eet'"));
  });
});

describe('zCompletion', () => {
  describe('コマンドを入力できる位置の場合', () => {
    test('空の文書のコマンド位置で補完する', () => expectGreetCandidate('¦'));

    test('字下げの後のコマンド位置で補完する', () => expectGreetCandidate('  ¦'));

    test('空行と字下げの後で補完する', () => expectGreetCandidate('\n  ¦'));

    test('セミコロンの後の空位置で補完する', () => expectGreetCandidate('print x; ¦'));

    test('パイプの後の空位置で補完する', () => expectGreetCandidate('print x | ¦'));

    test('論理積の後の空位置で補完する', () => expectGreetCandidate('true && ¦'));

    test('グループ冒頭の空位置で補完する', () => expectGreetCandidate('{ ¦'));

    test('サブシェル冒頭の空位置で補完する', () => expectGreetCandidate('( ¦'));

    test('ifの条件冒頭で補完する', () => expectGreetCandidate('if ¦'));

    test('then節の冒頭で補完する', () => expectGreetCandidate('if true; then ¦'));

    test('whileの条件冒頭で補完する', () => expectGreetCandidate('while ¦'));

    test('for本体の冒頭で補完する', () => expectGreetCandidate('for x in y; do ¦'));

    test('コマンド置換の冒頭で補完する', () => expectGreetCandidate('print "$(¦)"'));

    test('コマンド置換内の空白後で補完する', () => expectGreetCandidate('print "$(  ¦)"'));
  });
});

describe('zCompletion', () => {
  describe('関数候補を提示しない位置の場合', () => {
    test('通常の引数では関数候補を出さない', () => expectNoCandidates('print gr¦'));

    test('文字列内では関数候補を出さない', () => expectNoCandidates('print "gr¦"'));

    test('コメント内では関数候補を出さない', () => expectNoCandidates('# gr¦'));

    test('リダイレクト先では関数候補を出さない', () => expectNoCandidates('print > gr¦'));

    test('代入の値では関数候補を出さない', () => expectNoCandidates('value=gr¦'));

    test('forの列挙値では関数候補を出さない', () => expectNoCandidates('for x in gr¦; do :; done'));

    test('caseのパターンでは関数候補を出さない', () =>
      expectNoCandidates('case x in gr¦) :;; esac'));

    test('条件式では関数候補を出さない', () => expectNoCandidates('[[ gr¦ ]]'));

    test('算術式では関数候補を出さない', () => expectNoCandidates('(( gr¦ ))'));

    test('forのdoの位置では関数候補を出さない', () =>
      expectNoCandidates('for x in y\n ¦do :; done'));

    test('caseのパターン開始位置では関数候補を出さない', () =>
      expectNoCandidates('case x in\n ¦x) :;; esac'));

    test('builtin指定では関数候補を出さない', () => expectNoCandidates('builtin gr¦'));

    test('command指定では関数候補を出さない', () => expectNoCandidates('command gr¦'));

    test('ヒアドキュメント本文では関数候補を出さない', () =>
      expectNoCandidates('print <<END\ngr¦\nEND'));

    test('変数参照では関数候補を出さない', () => expectNoCandidates('$gr¦'));

    test('コマンド置換の引数では関数候補を出さない', () =>
      expectNoCandidates('print "x$(print gr¦)"'));
  });
});
