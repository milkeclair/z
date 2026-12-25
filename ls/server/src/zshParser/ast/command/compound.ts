import type { SourceRange } from '../../source/location';
import type { BaseNode } from '../common/base';
import type { DelimiterRanges } from '../common/delimiterRanges';
import type { RedirectNode } from '../redirect';
import type { ListNode } from '../sequence/list';
import type { ArithmeticExpansionNode, WordNode } from '../word';

/** 外側の開始・終端語と後置リダイレクトは、本体の構文から独立して読む。 */
type OuterSyntax = {
  readonly raw: string;
  readonly keywords: DelimiterRanges;
  readonly postBodyRedirects: readonly RedirectNode[];
};

type CompoundNode<Kind extends string> = BaseNode<Kind> & {
  readonly outerSyntax: OuterSyntax;
};

export type IfBranchNode = BaseNode<'ifBranch'> & {
  readonly keywords: DelimiterRanges;
  readonly condition: ListNode;
  readonly body: ListNode;
};

export type IfCommandNode = CompoundNode<'ifCommand'> & {
  readonly branches: readonly IfBranchNode[];
  readonly elseBody: ListNode | null;
};

type ConditionLoop<Kind extends string> = CompoundNode<Kind> & {
  readonly condition: ListNode;
  readonly body: ListNode;
};

export type WhileCommandNode = ConditionLoop<'whileCommand'>;

export type UntilCommandNode = ConditionLoop<'untilCommand'>;

export type IterationHeader =
  | {
      readonly form: 'arithmetic';
      readonly arithmetic: ArithmeticExpansionNode;
    }
  | {
      readonly form: 'variables';
      readonly variables: readonly WordNode[];
      readonly words: readonly WordNode[] | null;
    };

type Iteration<Kind extends string> = CompoundNode<Kind> & {
  readonly header: IterationHeader;
  readonly body: ListNode;
};

export type ForCommandNode = Iteration<'forCommand'>;

export type SelectCommandNode = Iteration<'selectCommand'>;

export type ForeachCommandNode = Iteration<'foreachCommand'>;

export type RepeatCommandNode = CompoundNode<'repeatCommand'> & {
  readonly count: WordNode | null;
  readonly body: ListNode;
};

export type CaseArmNode = BaseNode<'caseArm'> & {
  readonly patterns: readonly WordNode[];
  readonly body: ListNode;
  readonly terminator: {
    readonly range: SourceRange;
    readonly operator: ';;' | ';&' | ';|';
  } | null;
};

export type CaseCommandNode = CompoundNode<'caseCommand'> & {
  readonly subject: WordNode | null;
  readonly arms: readonly CaseArmNode[];
};

export type CompoundCommandNode =
  | IfCommandNode
  | WhileCommandNode
  | UntilCommandNode
  | ForCommandNode
  | SelectCommandNode
  | ForeachCommandNode
  | RepeatCommandNode
  | CaseCommandNode;
