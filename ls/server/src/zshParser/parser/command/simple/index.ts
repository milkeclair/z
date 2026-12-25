import { again, done, loop } from '../../../../util/loop';
import { pushStack, stackValues } from '../../../../util/stack';
import type { SimpleCommandNode, SimpleCommandSyntax } from '../../../ast';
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
import type { CollectedSyntax, SimpleCommandAccumulator } from './types';
import { readCommandWord } from './word';

export function parseSimpleCommand(state: ParseState): NodeResult<SimpleCommandNode> {
  const startState = skipTrivia(state);
  const accumulator = readCommandSyntax({
    state: startState,
    syntaxEndIndex: startState.index,
    collected: {
      precommandModifiers: null,
      prefixAssignments: null,
      commandName: null,
      arguments: null,
      redirects: null,
    },
  });
  const tokens = tokenSlice(accumulator.state, startState.index, accumulator.syntaxEndIndex);
  const syntax = finishSyntax(accumulator.collected);

  return {
    node: {
      kind: 'simpleCommand',
      range: enclosingRange(
        rangeFromTokens(tokens, currentToken(accumulator.state).range),
        syntax.redirects,
      ),
      syntax,
      semantic: createSimpleCommandSemantic(syntax),
    },
    state: accumulator.state,
  };
}

function finishSyntax(collected: CollectedSyntax): SimpleCommandSyntax {
  return {
    commandName: collected.commandName,
    precommandModifiers: Array.from(stackValues(collected.precommandModifiers)).toReversed(),
    prefixAssignments: Array.from(stackValues(collected.prefixAssignments)).toReversed(),
    arguments: Array.from(stackValues(collected.arguments)).toReversed(),
    redirects: Array.from(stackValues(collected.redirects)).toReversed(),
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
    (current.collected.commandName !== null &&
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
    collected: {
      ...parts.collected,
      redirects: pushStack(redirect.node, parts.collected.redirects),
    },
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
