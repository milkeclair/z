import type { Token } from '../../../lexer';
import type { NodeResult, ParseState } from '../../state';
import { readCaseBody } from './case';
import { readConditionalLoopBody, readIfBody } from './conditional';
import { type IterationGrammar, readIterationBody } from './iteration';
import type { CompoundContents, CompoundReaders } from './types';

/** 複合コマンドの開始語、終端語、対応する本体の読み取りを一つにする。 */
export type CompoundRule = {
  readonly close: 'fi' | 'esac' | 'end' | 'done';
  readonly read: (
    input: CompoundReaders & { readonly startState: ParseState; readonly opening: Token },
  ) => NodeResult<CompoundContents>;
};

function iterationRule(grammar: IterationGrammar): CompoundRule {
  return {
    close: grammar.close,
    read: ({ startState, readList, readWord }) =>
      readIterationBody({ startState, readList, readWord, grammar }),
  };
}

export const compoundRules: ReadonlyMap<string, CompoundRule> = new Map<string, CompoundRule>([
  ['if', { close: 'fi', read: readIfBody }],
  [
    'while',
    {
      close: 'done',
      read: ({ startState, readList }) =>
        readConditionalLoopBody({ startState, readList, kind: 'whileCommand' }),
    },
  ],
  [
    'until',
    {
      close: 'done',
      read: ({ startState, readList }) =>
        readConditionalLoopBody({ startState, readList, kind: 'untilCommand' }),
    },
  ],
  ['case', { close: 'esac', read: readCaseBody }],
  ['for', iterationRule({ syntax: 'for', kind: 'forCommand', close: 'done' })],
  ['select', iterationRule({ syntax: 'select', kind: 'selectCommand', close: 'done' })],
  ['foreach', iterationRule({ syntax: 'foreach', kind: 'foreachCommand', close: 'end' })],
  ['repeat', iterationRule({ syntax: 'repeat', kind: 'repeatCommand', close: 'done' })],
]);
