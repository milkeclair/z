import { readCaseBody } from './case';
import { readConditionalLoop, readIfBody } from './conditional';
import { type IterationGrammar, readIterationBody } from './iteration';
import { repeatRule } from './repeat';
import type { CompoundRule } from './types';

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
        readConditionalLoop({ startState, readList, kind: 'whileCommand' }),
    },
  ],
  [
    'until',
    {
      close: 'done',
      read: ({ startState, readList }) =>
        readConditionalLoop({ startState, readList, kind: 'untilCommand' }),
    },
  ],
  ['case', { close: 'esac', read: readCaseBody }],
  ['for', iterationRule({ syntax: 'for', kind: 'forCommand', close: 'done' })],
  ['select', iterationRule({ syntax: 'select', kind: 'selectCommand', close: 'done' })],
  ['foreach', iterationRule({ syntax: 'foreach', kind: 'foreachCommand', close: 'end' })],
  ['repeat', repeatRule],
]);
