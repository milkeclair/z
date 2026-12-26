import type { ListNode } from '../../src/zshParser/ast';

/** 先頭の関数定義に続く既知の呼び出しを構文位置から取得する。 */
export function callsAfterDefinition(items: ListNode['items'], name: string) {
  const definition = items[0]?.sublist;

  if (definition?.kind !== 'sublist' || definition.first.first.kind !== 'functionDefinition') {
    throw new Error('initial function definition required');
  }

  return items.slice(1).map(({ sublist }) => {
    const command = sublist.kind === 'sublist' ? sublist.first.first : null;

    if (command?.kind !== 'simpleCommand' || command.syntax.commandName?.word.raw !== name) {
      throw new Error(`${name} call required`);
    }

    return command;
  });
}
