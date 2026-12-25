import type { BaseNode } from '../base';
import type { DelimiterRanges } from '../delimiterRanges';
import type { RedirectNode } from '../redirect';

export type OpaqueCommandSyntax = 'condition' | 'arithmetic';

export type OpaqueCommandNode = BaseNode<'opaqueCommand'> & {
  readonly syntax: OpaqueCommandSyntax;
  readonly raw: string;
  readonly delimiters: DelimiterRanges;
  readonly postBodyRedirects: readonly RedirectNode[];
};
