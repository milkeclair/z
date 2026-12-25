import { DocumentRevision } from '../documentRevision';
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
  const revision = DocumentRevision.capture(input.document);
  const fingerprint: DocumentFingerprint = {
    kind: 'document',
    revision,
  };

  if (
    cached?.fingerprint.kind === 'document' &&
    DocumentRevision.same(cached.fingerprint.revision, fingerprint.revision)
  ) {
    return cached;
  }

  return {
    ...createZshFileHydration({
      sourceFile: input.absolutePath,
      file: input.relativePath,
      content: revision.content,
      options,
    }),
    fingerprint,
  };
}
