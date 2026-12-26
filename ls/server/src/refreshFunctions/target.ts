import type { FunctionDefinitionNode, WordNode } from '../zshParser/ast';
import type { SourceRange } from '../zshParser/source/location';
import type { FunctionInfo } from './functionInfo';

export type FunctionTarget = {
  readonly name: string;
  readonly location: {
    readonly uri: string;
    readonly displayPath: string;
    readonly isEmbedded?: true;
    readonly range: SourceRange;
  };
  readonly definition: FunctionDefinitionNode;
  readonly nameNode: WordNode;
  readonly info: FunctionInfo;
};

export type FunctionTargets = ReadonlyMap<string, readonly FunctionTarget[]>;
