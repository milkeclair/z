import { MarkupKind } from 'vscode-languageserver/node';

/** 表示用のMarkdownをLSPのMarkupContentへ変換する。 */
export function markdownContent(value: string): {
  readonly kind: 'markdown';
  readonly value: string;
} {
  return { kind: MarkupKind.Markdown, value };
}
