import type { TextDocument } from 'vscode-languageserver-textdocument';
import type { Diagnostics } from '../diagnostics/type';
import type { DiagnosticSnapshot } from './model';

export function validateTextDocument({
  diagnostics,
  textDocument,
}: {
  readonly diagnostics: Pick<DiagnosticSnapshot, 'files'>;
  readonly textDocument: Pick<TextDocument, 'uri' | 'version'>;
}): Diagnostics[] {
  const file = diagnostics.files.get(textDocument.uri);

  return file?.source.version === textDocument.version ? [...file.items] : [];
}
