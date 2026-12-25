import fs from 'node:fs';
import path from 'node:path';
import type { HydrationOptions } from './directive';
import type { DiskFingerprint, ZshHydrationEntry } from './entry';
import { hydrateZshFile } from './fileHydration';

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

/** stat後にファイルが消失・別種類へ変わった場合は対象外とし、それ以外のI/Oエラーは伝える。 */
function readDiskSource(filename: string): string | null {
  try {
    return fs.readFileSync(filename, 'utf-8');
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

  const content = readDiskSource(absolutePath);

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
