/** 二重引用内でバックスラッシュが特別に扱う文字を表す。 */
export function isDoubleEscape(char: string): boolean {
  return '$"\\\n'.includes(char) || char === '`';
}
