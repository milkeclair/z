import type { WordNode } from '../zshParser/ast';
import type { DecodedLiteral } from './literalTypes';
import type { CodeSourceMap } from './sourceMap';

export type EmbeddedSource = {
  readonly word: WordNode;
  readonly decoded: {
    readonly literal: DecodedLiteral;
    readonly prefix: string;
    readonly lineStarts: readonly number[];
  };
  readonly positions: {
    readonly root: CodeSourceMap;
    readonly local: CodeSourceMap;
  };
  readonly parent?: EmbeddedSource;
};
