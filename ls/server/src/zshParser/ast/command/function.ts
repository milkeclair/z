import type { SourceRange } from '../../lexer';
import type { BaseNode } from '../base';
import type { DocBlockNode } from '../docBlock';
import type { OptionNode } from '../option';
import type { RedirectNode } from '../redirect';
import type { WordNode } from '../word';
import type { CommandNode } from './index';

/** 開き括弧があり、終端が欠ける場合も表現する。 */
export type FunctionParentheses = {
  readonly open: SourceRange;
  readonly close: SourceRange | null;
};

/** functionキーワード形式だけがオプションを持つ。 */
export type FunctionHeader =
  | {
      readonly form: 'functionKeyword';
      readonly options: readonly OptionNode[];
      readonly names: readonly WordNode[];
      readonly parentheses: FunctionParentheses | null;
    }
  | {
      readonly form: 'shCompatible';
      readonly names: readonly WordNode[];
      readonly parentheses: FunctionParentheses | null;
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
