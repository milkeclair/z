import { again, done, loop } from '../../../../util/loop';
import type { IterationHeader, WordNode } from '../../../ast';
import { isOperator } from '../../../token';
import { bareWordText } from '../../boundary/bareWord';
import { endAtKeyword } from '../../boundary/keywordEnd';
import { startsWord } from '../../boundary/wordStart';
import type { ReadWord } from '../../readers';
import { tokenCursor } from '../../state/cursor';
import { addDiagnostic } from '../../state/diagnostic';
import { skipCommandTerm } from '../../state/skipCommandTerm';
import { skipTrivia } from '../../state/trivia';
import type { NodeResult, ParseState, ReadInput, ReadTransition } from '../../state/types';
import { readArithmeticHeader } from './arithmeticHeader';
import { takeKeyword } from './takeKeyword';
import type { CompoundContents, CompoundReaders } from './types';

type IterationHeaderResult = ReadTransition<{
  readonly header: IterationHeader;
}>;

type VariablesRead = ReadTransition<{ readonly variables: readonly WordNode[] }>;

function readVariables(variableStart: ParseState, readWord: ReadWord): VariablesRead {
  const variables: WordNode[] = [];

  return loop<ParseState, VariablesRead>(variableStart, (cursor) => {
    const token = tokenCursor(cursor).token;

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
    const position = tokenCursor(cursor);
    const token = position.token;

    if (
      token.kind === 'eof' ||
      token.kind === 'newline' ||
      isOperator(token, 'semicolon') ||
      isOperator(token, 'rightParen')
    ) {
      return done({ nextState: cursor, words });
    }

    if (!startsWord(cursor.source.tokens, cursor.index)) {
      return again(position.advance());
    }

    const word = readWord(cursor);
    words.push(word.node);

    return again(skipTrivia(word.nextState, 'inline'));
  });
}

function readVariableHeader({
  variables,
  syntax,
  readWord,
}: {
  readonly variables: VariablesRead;
  readonly syntax: 'for' | 'select' | 'foreach';
  readonly readWord: ReadWord;
}): IterationHeaderResult {
  const current =
    variables.variables.length === 0
      ? addDiagnostic({
          parseState: variables.nextState,
          kind: 'unexpectedToken',
          message: `Expected loop variable after ${syntax}`,
          tokens: [tokenCursor(variables.nextState).token],
        })
      : variables.nextState;
  const position = tokenCursor(current);
  const token = position.token;

  if (bareWordText(token) !== 'in' && !isOperator(token, 'leftParen') && syntax !== 'foreach') {
    return {
      nextState: current,
      header: { form: 'variables', variables: variables.variables, words: null },
    };
  }

  const values = readValues(skipTrivia(position.advance()), readWord);
  const next =
    isOperator(token, 'leftParen') && isOperator(tokenCursor(values.nextState).token, 'rightParen')
      ? tokenCursor(values.nextState).advance()
      : values.nextState;

  return {
    nextState: next,
    header: { form: 'variables', variables: variables.variables, words: values.words },
  };
}

export type IterationGrammar =
  | { readonly syntax: 'for'; readonly kind: 'forCommand'; readonly close: 'done' }
  | { readonly syntax: 'select'; readonly kind: 'selectCommand'; readonly close: 'done' }
  | { readonly syntax: 'foreach'; readonly kind: 'foreachCommand'; readonly close: 'end' };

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

  const iteration = isOperator(tokenCursor(current).token, 'arithmeticStart')
    ? readArithmeticHeader(current)
    : readVariableHeader({ variables: readVariables(current, readWord), syntax, readWord });
  const terms = skipCommandTerm(iteration.nextState);
  const ready = syntax === 'foreach' ? terms : takeKeyword(terms, 'do').nextState;
  const body = readList(ready, endAtKeyword(close));

  return {
    node: { kind, header: iteration.header, body: body.node },
    nextState: body.nextState,
  };
}
