import type { TextDocument } from 'vscode-languageserver-textdocument';
import { localFilePath } from '../util/localFilePath';
import { relativeProjectPath } from './relativeProjectPath';

export type DocumentInput = {
  readonly relativePath: string;
  readonly absolutePath: string;
  readonly document: TextDocument;
};

export function projectDocumentInputs(
  projectRoot: string,
  documents: readonly TextDocument[],
): readonly DocumentInput[] {
  return documents.flatMap((document) => {
    const absolutePath = localFilePath(document.uri);
    const relativePath = absolutePath ? relativeProjectPath(projectRoot, absolutePath) : null;

    if (!absolutePath || !relativePath) {
      return [];
    } else {
      return [
        {
          relativePath,
          absolutePath,
          document,
        },
      ];
    }
  });
}
