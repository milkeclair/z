import { again, done, loop } from '../../../../util/loop';
import { pushStack, type Stack, stackValues } from '../../../../util/stack';
import { delimitedEnd } from '../../../../zshGrammar/delimiters';
import type { ArithmeticExpansionNode, IterationHeader, WordNode } from '../../../ast';
import { findDelimitedTokenEnd } from '../../../source/delimitedTokenEnd';
import { findLineBoundaryIndex } from '../../../source/lineBoundaryIndex';
import { rangeFromTokens } from '../../../source/rangeFromTokens';
import { isOperator } from '../../../token';
import type { ReadWord } from '../../readers';
import type { NodeResult, ParseState, ReadTransition } from '../../state';
import {
  addDiagnostic,
  advanceState,
  currentToken,
  skipInlineTrivia,
  skipTrivia,
  tokenSlice,
} from '../../state';

import { endAt, isWord, isWordStart, skipCommandTerm, takeKeyword } from './syntax';
import type { CompoundContents, CompoundReaders } from './types';

type IterationHeaderResult = ReadTransition<{
  readonly header: IterationHeader;
}>;

function readRepeatHeader(state: ParseState, readWord: ReadWord): NodeResult<WordNode | null> {
  if (isWordStart(state)) {
    return readWord(state);
  }

  return {
    node: null,
    nextState: addDiagnostic({
      state,
      kind: 'unexpectedToken',
      message: 'Expected repeat count',
      tokens: [currentToken(state)],
    }),
  };
}

function readArithmeticHeader(state: ParseState): IterationHeaderResult {
  const start = state.index;
  const end = findDelimitedTokenEnd({
    source: state.source,
    index: state.index,
    kind: 'arithmetic',
  });
  const diagnosed =
    end === null
      ? addDiagnostic({
          state,
          kind: 'missingArithmeticEnd',
          message: 'Missing arithmetic for closing delimiter',
          tokens: [currentToken(state)],
        })
      : state;
  const current = {
    ...diagnosed,
    index: end === null ? findLineBoundaryIndex(state.source.tokens, state.index + 1) : end + 1,
  };
  const tokens = tokenSlice(current, { start });

  const arithmetic: ArithmeticExpansionNode = {
    kind: 'arithmeticExpansion',
    range: rangeFromTokens(tokens),
    raw: tokens.map((token) => token.value).join(''),
  };
  const invalid = end !== null && arithmeticSeparatorCount(arithmetic.raw.slice(2, -2)) !== 2;

  return {
    nextState: invalid
      ? addDiagnostic({
          state: current,
          kind: 'unexpectedToken',
          message: 'Arithmetic for requires two clause separators',
          tokens,
        })
      : current,
    header: { form: 'arithmetic', arithmetic },
  };
}

type VariablesRead = ReadTransition<{ readonly variables: readonly WordNode[] }>;

function readVariables(state: ParseState, readWord: ReadWord): VariablesRead {
  const initial: { readonly current: ParseState; readonly names: Stack<WordNode> | null } = {
    current: state,
    names: null,
  };

  return loop<typeof initial, VariablesRead>(initial, (progress) => {
    const token = currentToken(progress.current);

    if (
      token.kind !== 'word' ||
      (progress.names !== null && (isWord(token, 'in') || isWord(token, 'do')))
    ) {
      return done({
        nextState: progress.current,
        variables: Array.from(stackValues(progress.names)).toReversed(),
      });
    }

    const word = readWord(progress.current);

    return again({
      current: skipInlineTrivia(word.nextState),
      names: pushStack(word.node, progress.names),
    });
  });
}

type ValuesRead = ReadTransition<{ readonly words: readonly WordNode[] }>;

function readValues(state: ParseState, readWord: ReadWord): ValuesRead {
  const initial: { readonly current: ParseState; readonly words: Stack<WordNode> | null } = {
    current: state,
    words: null,
  };

  return loop<typeof initial, ValuesRead>(initial, (progress) => {
    const token = currentToken(progress.current);

    if (
      token.kind === 'eof' ||
      token.kind === 'newline' ||
      isOperator(token, 'semicolon') ||
      isOperator(token, 'rightParen')
    ) {
      return done({
        nextState: progress.current,
        words: Array.from(stackValues(progress.words)).toReversed(),
      });
    }

    const word = isWordStart(progress.current) ? readWord(progress.current) : null;

    return again({
      current: word ? skipInlineTrivia(word.nextState) : advanceState(progress.current),
      words: word ? pushStack(word.node, progress.words) : progress.words,
    });
  });
}

function readVariableHeader({
  startState,
  syntax,
  readWord,
}: {
  readonly startState: ParseState;
  readonly syntax: 'for' | 'select' | 'foreach';
  readonly readWord: ReadWord;
}): IterationHeaderResult {
  const variables = readVariables(startState, readWord);
  const current =
    variables.variables.length === 0
      ? addDiagnostic({
          state: variables.nextState,
          kind: 'unexpectedToken',
          message: `Expected loop variable after ${syntax}`,
          tokens: [currentToken(variables.nextState)],
        })
      : variables.nextState;
  const token = currentToken(current);

  if (!isWord(token, 'in') && !isOperator(token, 'leftParen') && syntax !== 'foreach') {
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
}: CompoundReaders & {
  readonly startState: ParseState;
  readonly grammar: IterationGrammar;
}): NodeResult<CompoundContents> {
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

function arithmeticSeparatorCount(text: string): number {
  const initial = { index: 0, count: 0 };

  return loop<typeof initial, number>(initial, (state) => {
    const { index, count } = state;

    if (index >= text.length) {
      return done(count);
    }

    const char = text[index];

    if (char === '\\') {
      return again({ index: index + 2, count });
    }

    if (char === '$' && (text[index + 1] === '(' || text[index + 1] === '{')) {
      const kind =
        text[index + 1] === '{' ? 'brace' : text[index + 2] === '(' ? 'arithmetic' : 'paren';

      return again({ index: delimitedEnd(text, index + 1, kind) ?? text.length, count });
    }

    if (char === '(' || char === "'" || char === '"' || text.charCodeAt(index) === 96) {
      const kind =
        char === '('
          ? 'patternParen'
          : char === "'"
            ? 'single'
            : char === '"'
              ? 'double'
              : 'backtick';

      return again({ index: delimitedEnd(text, index, kind) ?? text.length, count });
    }

    return again({ index: index + 1, count: count + (char === ';' ? 1 : 0) });
  });
}
