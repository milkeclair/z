import type { FunctionTargets } from '../refreshFunctions/target';
import type { ZshFileHydration } from '../zshHydrator/fileHydration';

/** 登録済みファイルの識別と、そのファイルに由来する関数の索引を共有する。 */
export type DefinitionProject = {
  readonly files: ReadonlyMap<string, ZshFileHydration>;
  readonly targets: FunctionTargets;
};
