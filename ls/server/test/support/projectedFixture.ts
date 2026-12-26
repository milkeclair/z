import { projectFileFunctions } from '../../src/refreshFunctions/projectFileFunctions';
import { hydrateFixture } from './hydrateFixture';

/** 一つの原文から付加済みファイルと、それに対応する関数索引を作る。 */
export function projectedFixture(input: Parameters<typeof hydrateFixture>[0]) {
  const file = hydrateFixture(input);

  return { file, targets: projectFileFunctions(file) };
}
