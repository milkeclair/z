import { again, done, loop } from '../../../../util/loop';
import type { IterationHeader, WordNode } from '../../../ast';
import { isOperator } from '../../../token';
import { bareWordText } from '../../boundary/bareWord';
import type { ReadWord } from '../../readers';
import { advanceState, currentToken } from '../../state/cursor';
import { addDiagnostic } from '../../state/diagnostic';
import { skipCommandTerm } from '../../state/skipCommandTerm';
import { skipTrivia } from '../../state/trivia';
import type { NodeResult, ParseState, ReadInput, ReadTransition } from '../../state/types';
import { readArithmeticHeader } from './arithmeticHeader';
import { endAt, isWordStart, takeKeyword } from './syntax';
import type { CompoundContents, CompoundReaders } from './types';

type IterationHeaderResult = ReadTransition<{
  readonly header: IterationHeader;
}>;

function readRepeatHeader(countStart: ParseState, readWord: ReadWord): NodeResult<WordNode | null> {
  if (isWordStart(countStart)) {
    return readWord(countStart);
  }

  return {
    node: null,
    nextState: addDiagnostic({
      parseState: countStart,
      kind: 'unexpectedToken',
      message: 'Expected repeat count',
      tokens: [currentToken(countStart)],
    }),
  };
}

type VariablesRead = ReadTransition<{ readonly variables: readonly WordNode[] }>;

function readVariables(variableStart: ParseState, readWord: ReadWord): VariablesRead {
  const variables: WordNode[] = [];

  return loop<ParseState, VariablesRead>(variableStart, (cursor) => {
    const token = currentToken(cursor);

    const keyword = bareWordText(token);

    if (token.kind !== 'word' || (variables.length > 0 && (keyword === 'in' || keyword === 'do'))) {
      return done({ nextState: cursor, variables });
    }

    const word = readWord(cursor);
    variables.push(word.node);

    return again(skipTrivia(word.nextState, 'inline'));
  });
}

type ValuesRead = ReadTransition<{ readonly words: readonly WordNode[] }>;

function readValues(valueStart: ParseState, readWord: ReadWord): ValuesRead {
  const words: WordNode[] = [];

  return loop<ParseState, ValuesRead>(valueStart, (cursor) => {
    const token = currentToken(cursor);

    if (
      token.kind === 'eof' ||
      token.kind === 'newline' ||
      isOperator(token, 'semicolon') ||
      isOperator(token, 'rightParen')
    ) {
      return done({ nextState: cursor, words });
    }

    if (!isWordStart(cursor)) {
      return again(advanceState(cursor));
    }

    const word = readWord(cursor);
    words.push(word.node);

    return again(skipTrivia(word.nextState, 'inline'));
  });
}

function readVariableHeader({
  startState,
  syntax,
  readWord,
}: ReadInput<{
  readonly syntax: 'for' | 'select' | 'foreach';
  readonly readWord: ReadWord;
}>): IterationHeaderResult {
  const variables = readVariables(startState, readWord);
  const current =
    variables.variables.length === 0
      ? addDiagnostic({
          parseState: variables.nextState,
          kind: 'unexpectedToken',
          message: `Expected loop variable after ${syntax}`,
          tokens: [currentToken(variables.nextState)],
        })
      : variables.nextState;
  const token = currentToken(current);

  if (bareWordText(token) !== 'in' && !isOperator(token, 'leftParen') && syntax !== 'foreach') {
    return {
      nextState: current,
      header: { form: 'variables', variables: variables.variables, words: null },
    };
  }

  const values = readValues(skipTrivia(advanceState(current)), readWord);
  const next =
    isOperator(token, 'leftParen') && isOperator(currentToken(values.nextState), 'rightParen')
      ? advanceState(values.nextState)
      : values.nextState;

  return {
    nextState: next,
    header: { form: 'variables', variables: variables.variables, words: values.words },
  };
}

export type IterationGrammar =
  | { readonly syntax: 'for'; readonly kind: 'forCommand'; readonly close: 'done' }
  | { readonly syntax: 'select'; readonly kind: 'selectCommand'; readonly close: 'done' }
  | { readonly syntax: 'foreach'; readonly kind: 'foreachCommand'; readonly close: 'end' }
  | { readonly syntax: 'repeat'; readonly kind: 'repeatCommand'; readonly close: 'done' };

export function readIterationBody({
  startState,
  readList,
  readWord,
  grammar,
}: ReadInput<
  CompoundReaders & {
    readonly grammar: IterationGrammar;
  }
>): NodeResult<CompoundContents> {
  const current = skipTrivia(startState);
  const { syntax, kind, close } = grammar;

  if (syntax === 'repeat') {
    const count = readRepeatHeader(current, readWord);
    const ready = takeKeyword(skipCommandTerm(count.nextState), 'do').nextState;
    const body = readList(ready, endAt(close));

    return {
      node: { kind: 'repeatCommand', count: count.node, body: body.node },
      nextState: body.nextState,
    };
  }

  const iteration = isOperator(currentToken(current), 'arithmeticStart')
    ? readArithmeticHeader(current)
    : readVariableHeader({ startState: current, syntax, readWord });
  const terms = skipCommandTerm(iteration.nextState);
  const ready = syntax === 'foreach' ? terms : takeKeyword(terms, 'do').nextState;
  const body = readList(ready, endAt(close));

  return {
    node: { kind, header: iteration.header, body: body.node },
    nextState: body.nextState,
  };
}
