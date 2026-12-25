import { type CodeSourceMap, codeRange } from '../embeddedSource/sourceMap';
import type { FunctionDefinitionNode, WordNode } from '../zshParser/ast';
import type { FunctionInfo } from './functionInfo';

export type FunctionTarget = {
  readonly name: string;
  readonly uri: string;
  readonly definition: FunctionDefinitionNode;
  readonly nameNode: WordNode;
  readonly info: FunctionInfo;
  readonly source?: CodeSourceMap;
};

export type FunctionTargets = ReadonlyMap<string, readonly FunctionTarget[]>;

/** 埋め込みコードの定義位置を元の文書へ戻す。 */
export function targetRange(target: FunctionTarget) {
  return target.source ? codeRange(target.source, target.nameNode.range) : target.nameNode.range;
}
