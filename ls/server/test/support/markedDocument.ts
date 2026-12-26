import { TextDocument } from 'vscode-languageserver-textdocument';

/** テスト原文のカーソルマーカーを取り除き、元のUTF-16位置で文書への要求を作る。 */
export function markedDocument(source: string, uri: string) {
  const offset = source.indexOf('¦');

  if (offset < 0) {
    throw new Error('cursor required');
  }

  const document = TextDocument.create(uri, 'shellscript', 1, source.replace('¦', ''));

  return { document, offset };
}
