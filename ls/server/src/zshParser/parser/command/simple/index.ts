import { again, done, loop } from '../../../../util/loop';
import type { SimpleCommandNode } from '../../../ast';
import type { Token } from '../../../lexer';
import { isCommandBoundary } from '../../boundary';
import { enclosingRange, rangeFromTokens } from '../../range';
import { isRedirectStart, readRedirectNode } from '../../redirect';
import type { NodeResult, ParseState } from '../../state';
import {
  addDiagnostic,
  advanceState,
  currentToken,
  skipInlineTrivia,
  skipTrivia,
  tokenSlice,
} from '../../state';
import { isParenthesizedWordStart, isProcessSubstitutionStart } from '../../word/composite/token';
import { createSimpleCommandSemantic } from './semantic';
import type { SimpleCommandAccumulator } from './types';
import { readCommandWord } from './word';

export function parseSimpleCommand(state: ParseState): NodeResult<SimpleCommandNode> {
  const startState = skipTrivia(state);
  const accumulator = readCommandSyntax({
    state: startState,
    syntaxEndIndex: startState.index,
    syntax: {
      precommandModifiers: [],
      prefixAssignments: [],
      commandName: null,
      arguments: [],
      redirects: [],
    },
  });
  const tokens = tokenSlice(accumulator.state, startState.index, accumulator.syntaxEndIndex);

  return {
    node: {
      kind: 'simpleCommand',
      range: enclosingRange(
        rangeFromTokens(tokens, currentToken(accumulator.state).range),
        accumulator.syntax.redirects,
      ),
      syntax: accumulator.syntax,
      semantic: createSimpleCommandSemantic(accumulator.syntax),
    },
    state: accumulator.state,
  };
}

function readCommandSyntax(initial: SimpleCommandAccumulator): SimpleCommandAccumulator {
  return loop(initial, (progress) => {
    const current = { ...progress, state: skipInlineTrivia(progress.state) };
    const token = currentToken(current.state);

    if (current.state.stopped || isCommandBoundary(token) || token.kind === 'comment') {
      return done(current);
    }

    return again(readCommandPart(current, token));
  });
}

function readCommandPart(
  current: SimpleCommandAccumulator,
  token: Token,
): SimpleCommandAccumulator {
  if (isRedirectStart(current.state)) {
    return readRedirect(current);
  }

  if (
    token.kind === 'word' ||
    isProcessSubstitutionStart(current.state.tokens, current.state.index) ||
    (current.syntax.commandName !== null &&
      isParenthesizedWordStart(current.state.tokens, current.state.index))
  ) {
    return readCommandWord(current, token);
  }

  return readUnexpectedToken(current, token);
}

function readRedirect(parts: SimpleCommandAccumulator): SimpleCommandAccumulator {
  const redirect = readRedirectNode(parts.state);

  return {
    ...parts,
    state: redirect.state,
    syntaxEndIndex: redirect.syntaxEndIndex,
    syntax: { ...parts.syntax, redirects: [...parts.syntax.redirects, redirect.node] },
  };
}

function readUnexpectedToken(
  parts: SimpleCommandAccumulator,
  token: Token,
): SimpleCommandAccumulator {
  const diagnosed = addDiagnostic({
    state: parts.state,
    kind: 'unexpectedToken',
    message: `Unexpected token in simple command: ${token.value}`,
    tokens: [token],
  });
  const nextState = advanceState(diagnosed);

  return {
    ...parts,
    state: nextState,
    syntaxEndIndex: nextState.index,
  };
}
