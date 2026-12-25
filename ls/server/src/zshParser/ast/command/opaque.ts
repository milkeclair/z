import type { BaseNode } from '../common/base';
import type { DelimiterRanges } from '../common/delimiterRanges';
import type { RedirectNode } from '../redirect';

type OpaqueCommandSyntax = 'condition' | 'arithmetic';

export type OpaqueCommandNode = BaseNode<'opaqueCommand'> & {
  readonly syntax: OpaqueCommandSyntax;
  readonly outerSyntax: {
    readonly raw: string;
    readonly delimiters: DelimiterRanges;
    readonly postBodyRedirects: readonly RedirectNode[];
  };
};
