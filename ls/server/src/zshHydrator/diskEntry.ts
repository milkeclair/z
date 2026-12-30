import fs from 'node:fs';
import path from 'node:path';
import type { HydrationOptions } from './directive';
import type { DiskFingerprint, ZshHydrationEntry } from './entry';
import { hydrateZshFile } from './fileHydration';
import { statRegularFile } from './statRegularFile';
import { whenAvailable } from './whenAvailable';

type DiskInput = {
  readonly cached: ZshHydrationEntry | undefined;
  readonly projectRoot: string;
  readonly relativePath: string;
  readonly options: HydrationOptions;
  readonly maxBytes?: number;
};

export function hydrateDiskFile({
  cached,
  projectRoot,
  relativePath,
  options,
  maxBytes = Infinity,
}: DiskInput): ZshHydrationEntry | null {
  const absolutePath = path.join(projectRoot, relativePath);
  const stat = statRegularFile(absolutePath);

  if (!stat || stat.size > maxBytes) {
    return null;
  }

  const fingerprint: DiskFingerprint = {
    kind: 'disk',
    mtimeMs: stat.mtimeMs,
    ctimeMs: stat.ctimeMs,
    size: stat.size,
  };

  if (
    cached?.fingerprint.kind === 'disk' &&
    cached.fingerprint.mtimeMs === fingerprint.mtimeMs &&
    cached.fingerprint.ctimeMs === fingerprint.ctimeMs &&
    cached.fingerprint.size === fingerprint.size
  ) {
    return cached;
  }

  const content = whenAvailable(() => fs.readFileSync(absolutePath, 'utf-8'));

  if (content === null) {
    return null;
  }

  return {
    ...hydrateZshFile({
      sourceFile: absolutePath,
      file: relativePath,
      content,
      options,
    }),
    fingerprint,
  };
}
