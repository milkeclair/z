export function doubleEscape(char: string): boolean {
  return '$"\\\n'.includes(char) || char.charCodeAt(0) === 96;
}
