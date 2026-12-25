import type { BaseNode } from '../base';
import type { DelimiterRanges } from '../delimiterRanges';
import type { DocBlockNode } from '../docBlock';
import type { OptionNode } from '../option';
import type { RedirectNode } from '../redirect';
import type { WordNode } from '../word';
import type { CommandNode } from './index';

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
