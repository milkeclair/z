import { TextDocument } from 'vscode-languageserver-textdocument';

/** UTF-16のオフセットから原文の行・列を独立に求め、テスト用の範囲を組み立てる。 */
export function rangeFixture(
  content: string,
  { start, end }: { readonly start: number; readonly end: number },
) {
  const document = TextDocument.create('file:///fixture.zsh', 'shellscript', 1, content);

  return {
    start: { ...document.positionAt(start), offset: start },
    end: { ...document.positionAt(end), offset: end },
  };
}
