/** 単独のprintの引数を含め、複合コマンドの本体を期待する構文モデル。 */
export function printBody(argument: string) {
  return {
    kind: 'list',
    items: [
      {
        sublist: {
          first: {
            first: {
              kind: 'simpleCommand',
              syntax: { commandName: { value: 'print' }, arguments: [{ raw: argument }] },
            },
          },
        },
      },
    ],
  };
}
