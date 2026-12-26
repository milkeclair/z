/** 順序を比較できる、名前が連番の入力を作る。 */
export function numberedInputs({
  prefix,
  count,
  suffix = '',
}: {
  readonly prefix: string;
  readonly count: number;
  readonly suffix?: string;
}): string[] {
  return Array.from(Array.from({ length: count }).keys(), (index) => `${prefix}${index}${suffix}`);
}
