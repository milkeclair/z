export type DocumentRevision = {
  readonly version: number;
  readonly content: string;
};

export function sameDocumentRevision(left: DocumentRevision, right: DocumentRevision): boolean {
  return left.version === right.version && left.content === right.content;
}
