/** CRLFの改行位置はLFの直後とし、UTF-16オフセットで列挙する。 */
export function* lineBreaks(
  text: string,
  { start = 0, end = text.length }: { readonly start?: number; readonly end?: number } = {},
): Generator<number> {
  for (const match of text.slice(start, end).matchAll(/\r\n|\r|\n/g)) {
    const offset = start + match.index + match[0].length;

    // 範囲の末尾がCRLFの途中なら、そのLFを消費するまでは改行しない。
    if (match[0] === '\r' && offset === end && text[offset] === '\n') {
      continue;
    }

    yield offset;
  }
}
