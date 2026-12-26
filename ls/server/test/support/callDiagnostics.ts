/** 構文や書式の診断とは分け、コマンドと引数の契約に関する診断を比較する。 */
export function callDiagnostics<Item extends { readonly code?: string | number }>(
  items: readonly Item[],
): Item[] {
  return items.filter(
    ({ code }) =>
      code === 'undefined-command' ||
      code === 'missing-positional-argument' ||
      code === 'missing-named-argument',
  );
}
