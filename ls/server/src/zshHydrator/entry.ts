import type { DocumentRevision } from '../util/documentRevision';
import type { ZshFileHydration } from './fileHydration';

export type DiskFingerprint = {
  readonly kind: 'disk';
  readonly mtimeMs: number;
  readonly ctimeMs: number;
  readonly size: number;
};

export type DocumentFingerprint = {
  readonly kind: 'document';
  readonly revision: DocumentRevision;
};

export type ZshHydrationEntry = ZshFileHydration & {
  readonly fingerprint: DiskFingerprint | DocumentFingerprint;
};
