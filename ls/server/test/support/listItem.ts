import type { parseSource } from './parseSource';

type ListItem = ReturnType<typeof parseSource>['ast']['syntax']['body']['items'][number];

/** 入力が欠けている場合と、期待したコマンドの種類が異なる場合を区別する。 */
export function listItem(item: ListItem | undefined) {
  if (!item) {
    throw new Error('listItemがありません');
  }

  const { sublist } = item;
  const command = sublist.kind === 'sublist' ? sublist.first.first : sublist;

  return {
    command,
    get simple() {
      if (command.kind !== 'simpleCommand') {
        throw new Error(`simpleCommandではありません: ${command.kind}`);
      }

      return command;
    },
    get sublist() {
      if (sublist.kind !== 'sublist') {
        throw new Error('sublistではありません');
      }

      return sublist;
    },
  };
}
