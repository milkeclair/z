import { globSync } from 'glob';
import { hydrateDiskFile } from './diskEntry';
import { DiskScope } from './diskScope';
import { hydrateOpenDocument } from './documentEntry';
import type { ZshHydrator } from './hydrator';
import type { DocumentInput } from './inputs';

export function scanProject({
  previous,
  projectRoot,
  documents,
}: {
  readonly previous: Pick<ZshHydrator, 'files' | 'options'>;
  readonly projectRoot: string;
  readonly documents: readonly DocumentInput[];
}): ZshHydrator {
  const { options, files: cachedFiles } = previous;
  const diskFiles = globSync('**/*.zsh', {
    cwd: projectRoot,
    nodir: true,
    dot: true,
    // 拡張子と除外名はファイルシステムの照合ではなく、差分更新と同じ文字列規則で判定する。
    nocase: false,
    ignore: DiskScope.ignorePatterns,
  }).toSorted();
  const documentsByPath = new Map(documents.map((input) => [input.relativePath, input]));

  const diskEntries = diskFiles.flatMap((relativePath) => {
    const document = documentsByPath.get(relativePath);
    const entry = document
      ? hydrateOpenDocument({ cached: cachedFiles.get(relativePath), input: document, options })
      : hydrateDiskFile({
          cached: cachedFiles.get(relativePath),
          projectRoot,
          relativePath,
          options,
        });

    return entry ? [entry] : [];
  });
  const files = new Map(diskEntries.map((entry) => [entry.file, entry]));
  // glob以降に読み込み対象から外れたパスは、ディスクの索引にも残さない。
  const diskPaths = new Set(files.keys());

  for (const input of documents) {
    if (!diskPaths.has(input.relativePath)) {
      const entry = hydrateOpenDocument({
        cached: cachedFiles.get(input.relativePath),
        input,
        options,
      });

      files.set(entry.file, entry);
    }
  }

  return {
    projectRoot,
    options,
    files,
    diskPaths,
  };
}
