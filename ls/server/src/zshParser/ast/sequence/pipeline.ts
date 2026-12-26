import type { OperatorKind } from '../../lexer';
import type { CommandNode } from '../command';
import type { BaseNode } from '../common/base';

type PipelinePrefix = {
  readonly timing: PipelineTimingNode | null;
  readonly modifier: PipelineModifierNode | null;
};

export type PipelineNode = BaseNode<'pipeline'> & {
  readonly prefix: PipelinePrefix | null;
  readonly first: CommandNode;
  readonly rest: readonly PipelineContinuation[];
};

type PipelineContinuation = {
  readonly operator: PipelineOperatorNode;
  readonly command: CommandNode;
};

export type PipelineOperatorNode = BaseNode<'pipelineOperator'> & {
  readonly type: Extract<OperatorKind, 'pipe' | 'pipeErr'>;
};

export type PipelineModifierNode = BaseNode<'pipelineModifier'> & {
  readonly type: 'bang' | 'coproc';
};

export type PipelineTimingNode = BaseNode<'pipelineTiming'>;
