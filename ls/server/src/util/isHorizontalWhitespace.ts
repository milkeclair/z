/** シェルで行を区切らずに字句を分ける空白。 */
export function isHorizontalWhitespace(char: string): boolean {
  return char === ' ' || char === '\t';
}
