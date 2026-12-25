import { sameDocumentRevision } from '../documentRevision';
import type { HydrationOptions } from './directive';
import type { DocumentFingerprint, ZshHydrationEntry } from './entry';
import { createZshFileHydration } from './fileHydration';
import type { DocumentInput } from './inputs';

export function hydrateOpenDocument({
  cached,
  input,
  options,
}: {
  readonly cached: ZshHydrationEntry | undefined;
  readonly input: DocumentInput;
  readonly options: HydrationOptions;
}): ZshHydrationEntry {
  const content = input.document.getText();
  const fingerprint: DocumentFingerprint = {
    kind: 'document',
    revision: { content, version: input.document.version },
  };

  if (
    cached?.fingerprint.kind === 'document' &&
    sameDocumentRevision(cached.fingerprint.revision, fingerprint.revision)
  ) {
    return cached;
  }

  return {
    ...createZshFileHydration({
      sourceFile: input.absolutePath,
      file: input.relativePath,
      content,
      options,
    }),
    fingerprint,
  };
}
