import type { BaseNode } from '../common/base';
import type { DelimiterRanges } from '../common/delimiterRanges';
import type { DocBlockNode } from '../documentation/docBlock';
import type { RedirectNode } from '../redirect';
import type { WordNode } from '../word';
import type { CommandNode } from './index';
import type { OptionNode } from './option';

/** functionキーワード形式だけがオプションを持つ。 */
export type FunctionHeader =
  | {
      readonly form: 'functionKeyword';
      readonly options: readonly OptionNode[];
      readonly names: readonly WordNode[];
      readonly parentheses: DelimiterRanges | null;
    }
  | {
      readonly form: 'shCompatible';
      readonly names: readonly WordNode[];
      readonly parentheses: DelimiterRanges | null;
    };

type FunctionDefinitionSyntax = {
  readonly header: FunctionHeader;
  readonly body: FunctionBodyNode;
  readonly postBodyRedirects: readonly RedirectNode[];
};

/** 宣言の構文と、関連付けられたドキュメントコメントを区別する。 */
export type FunctionDefinitionNode = BaseNode<'functionDefinition'> & {
  readonly syntax: FunctionDefinitionSyntax;
  readonly leadingDoc: DocBlockNode | null;
};

export type FunctionBodyNode = CommandNode;
