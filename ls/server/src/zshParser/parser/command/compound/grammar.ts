import type { Token } from '../../../lexer';
import type { CommandReaders } from '../../readers';
import type { NodeResult, ParseState } from '../../state';
import { readCaseBody } from './case';
import { readConditionalLoopBody, readIfBody } from './conditional';
import { readIterationBody } from './iteration';
import type { CompoundContents } from './types';

/** 複合コマンドの開始語、終端語、対応する本体の読み取りを一つにする。 */
export type CompoundRule = {
  readonly close: 'fi' | 'esac' | 'end' | 'done';
  readonly read: (
    state: ParseState,
    context: CommandReaders,
    open: Token,
  ) => NodeResult<CompoundContents>;
};

function iterationRule(syntax: 'for' | 'select' | 'foreach' | 'repeat'): CompoundRule {
  const close = syntax === 'foreach' ? 'end' : 'done';

  return {
    close,
    read: (state, context) => readIterationBody(state, context, syntax, close),
  };
}

export const compoundRules: ReadonlyMap<string, CompoundRule> = new Map<string, CompoundRule>([
  ['if', { close: 'fi', read: readIfBody }],
  [
    'while',
    {
      close: 'done',
      read: (state, context) => readConditionalLoopBody(state, context, 'whileCommand'),
    },
  ],
  [
    'until',
    {
      close: 'done',
      read: (state, context) => readConditionalLoopBody(state, context, 'untilCommand'),
    },
  ],
  ['case', { close: 'esac', read: readCaseBody }],
  ['for', iterationRule('for')],
  ['select', iterationRule('select')],
  ['foreach', iterationRule('foreach')],
  ['repeat', iterationRule('repeat')],
]);
