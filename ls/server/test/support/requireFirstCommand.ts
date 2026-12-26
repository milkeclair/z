import type { ListNode } from '../../src/zshParser/ast';

/** 単純コマンドを前提とするfixtureの不備を、利用する処理の失敗と区別する。 */
export function requireFirstCommand(body: ListNode) {
  const sublist = body.items[0]?.sublist;
  const command = sublist?.kind === 'sublist' ? sublist.first.first : null;

  if (command?.kind !== 'simpleCommand') {
    throw new Error('fixtureの先頭が単純コマンドではありません');
  }

  return command;
}
