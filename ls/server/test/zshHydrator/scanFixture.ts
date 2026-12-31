import { expect } from 'vitest';
import { analyzeFixture } from '../support/analyzeFixture';

/** 文書と変更通知から索引を更新し、同じ入力を全走査した場合のファイルと候補を照合する。 */
export function scanFixture(input: Parameters<typeof analyzeFixture>[0]) {
  const { snapshot, diagnostics } = analyzeFixture(input);
  const index = snapshot.hydrator;

  function expectScanParity() {
    const fresh = analyzeFixture({
      projectRoot: input.projectRoot,
      documents: input.documents,
    }).snapshot;
    expect([...index.files.keys()]).toEqual([...fresh.hydrator.files.keys()]);
    expect([...index.diskPaths].toSorted()).toEqual([...fresh.hydrator.diskPaths].toSorted());

    for (const [filename, entry] of index.files) {
      expect(entry).toEqual(fresh.hydrator.files.get(filename));
    }

    expect(snapshot.targets).toEqual(fresh.targets);
  }

  return { index, snapshot, diagnostics, expectScanParity };
}
