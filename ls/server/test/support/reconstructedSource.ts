/** 原文を復元できることを、Parser側の索引や座標計算を使わずに検証する。 */
export function reconstructedSource(tokens: readonly { readonly value: string }[]): string {
  return tokens.map((token) => token.value).join('');
}
