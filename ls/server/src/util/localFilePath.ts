import { fileURLToPath } from 'node:url';

/** ローカルファイルとして解釈できるURIだけをパスへ変換する。 */
export function localFilePath(uri: string | null | undefined): string | null {
  if (!uri) {
    return null;
  }

  try {
    return fileURLToPath(uri);
  } catch {
    return null;
  }
}
