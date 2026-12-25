import fs from 'node:fs';
import path from 'node:path';
import type { HydrationOptions } from './directive';
import type { DiskFingerprint, ZshHydrationEntry } from './entry';
import { createZshFileHydration } from './fileHydration';

function unavailableFile(error: unknown): boolean {
  return (
    error instanceof Error &&
    'code' in error &&
    (error.code === 'ENOENT' || error.code === 'ENOTDIR' || error.code === 'EISDIR')
  );
}

export function statRegularFile(filename: string): fs.Stats | null {
  try {
    const stat = fs.statSync(filename);

    return stat.isFile() ? stat : null;
  } catch (error) {
    if (unavailableFile(error)) {
      return null;
    }

    throw error;
  }
}

export function hydrateDiskFile({
  cached,
  projectRoot,
  relativePath,
  options,
}: {
  readonly cached: ZshHydrationEntry | undefined;
  readonly projectRoot: string;
  readonly relativePath: string;
  readonly options: HydrationOptions;
}): ZshHydrationEntry | null {
  const absolutePath = path.join(projectRoot, relativePath);
  const stat = statRegularFile(absolutePath);

  if (!stat) {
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

  try {
    return {
      ...createZshFileHydration({
        sourceFile: absolutePath,
        file: relativePath,
        content: fs.readFileSync(absolutePath, 'utf-8'),
        options,
      }),
      fingerprint,
    };
  } catch (error) {
    if (unavailableFile(error)) {
      return null;
    }

    throw error;
  }
}
