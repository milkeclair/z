import { Buffer, isUtf8 } from 'node:buffer';

/** ANSI引用のBOMは文字として残し、位置対応に元のバイト幅が必要な場合だけ不正な列を拒否する。 */
export function decodeUtf8(bytes: Uint8Array, malformed: 'reject' | 'replace'): string {
  if (malformed === 'reject' && !isUtf8(bytes)) {
    throw new TypeError('Invalid UTF-8 byte sequence');
  }

  return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('utf8');
}
