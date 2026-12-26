/** UTF-8バイトの先頭にあるBOMも文字データとして保持し、不正な列の処理を呼び出し側が選ぶ。 */
export function decodeUtf8(bytes: Uint8Array, malformed: 'reject' | 'replace'): string {
  return new TextDecoder('utf-8', { fatal: malformed === 'reject', ignoreBOM: true }).decode(bytes);
}
