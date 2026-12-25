import { type CodeSourceMap, codeRange } from '../embeddedSource/sourceMap';
import type { FunctionDefinitionNode, WordNode } from '../zshParser/ast';
import type { FunctionInfo } from './functionInfo';

export type FunctionTarget = {
  readonly name: string;
  readonly location: {
    readonly uri: string;
    readonly displayPath: string;
    readonly source?: CodeSourceMap;
  };
  readonly definition: FunctionDefinitionNode;
  readonly nameNode: WordNode;
  readonly info: FunctionInfo;
};

export type FunctionTargets = ReadonlyMap<string, readonly FunctionTarget[]>;

/** 埋め込みコードの定義位置を元の文書へ戻す。 */
export function targetRange(target: FunctionTarget) {
  return target.location.source
    ? codeRange(target.location.source, target.nameNode.range)
    : target.nameNode.range;
}
