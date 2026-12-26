import type { ZshFileHydration } from '../zshHydrator/fileHydration';
import type { SimpleCommandNode } from '../zshParser/ast';
import type { ResolutionContext } from './resolutionContext';

/** 一つのソースに属する呼び出しと、そこで有効なシェル名の解決環境。 */
export type CallSource = {
  readonly file: ZshFileHydration;
  readonly calls: readonly SimpleCommandNode[];
  readonly context: ResolutionContext;
};
