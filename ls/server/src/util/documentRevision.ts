export type DocumentRevision = {
  readonly version: number;
  readonly content: string;
};

type OpenDocument = {
  readonly version: number;
  readonly getText: () => string;
};

function captureRevision(document: OpenDocument): DocumentRevision {
  return { version: document.version, content: document.getText() };
}

function sameRevision(left: DocumentRevision, right: DocumentRevision): boolean {
  return left.version === right.version && left.content === right.content;
}

/** 版だけでは同じとは限らないため、文書の内容も合わせて取得・照合する。 */
export const DocumentRevision = { capture: captureRevision, same: sameRevision };
