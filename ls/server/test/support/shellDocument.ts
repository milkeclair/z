import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { TextDocument } from 'vscode-languageserver-textdocument';

/** プロジェクト内のファイル位置と編集中の版・内容からシェル文書を用意する。 */
export function createShellDocument({
  root,
  file,
  version = 1,
  content,
}: {
  readonly root: string;
  readonly file: string;
  readonly version?: number;
  readonly content: string;
}): TextDocument {
  return TextDocument.create(
    pathToFileURL(path.join(root, file)).href,
    'shellscript',
    version,
    content,
  );
}
