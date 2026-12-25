import { again, done, loop } from '../../../../util/loop';
import { pushStack, stackValues } from '../../../../util/stack';
import type { SimpleCommandNode, SimpleCommandSyntax } from '../../../ast';
import type { Token } from '../../../lexer';
import { enclosingRange } from '../../../source/enclosingRange';
import { rangeFromTokens } from '../../../source/rangeFromTokens';
import { isCommandBoundary } from '../../boundary/command';
import { isParenthesizedWordStart } from '../../boundary/parenthesizedWordStart';
import { isProcessSubstitutionStart } from '../../boundary/processSubstitutionStart';
import type { ReadWord } from '../../readers';
import { isRedirectStart, readRedirectNode } from '../../redirect';
import { advanceState, currentToken, tokenSlice } from '../../state/cursor';
import { addDiagnostic } from '../../state/diagnostic';
import { skipTrivia } from '../../state/trivia';
import type { NodeResult, ParseState } from '../../state/types';
import { createSimpleCommandSemantic } from './semantic';
import type { CollectedSyntax, SimpleCommandAccumulator } from './types';
import { readCommandWord } from './word';

export function parseSimpleCommand(
  state: ParseState,
  readWord: ReadWord,
): NodeResult<SimpleCommandNode> {
  const startState = skipTrivia(state);
  const accumulator = readCommandSyntax(
    {
      state: startState,
      syntaxEndIndex: startState.index,
      collected: {
        precommandModifiers: null,
        prefixAssignments: null,
        commandName: null,
        arguments: null,
        redirects: null,
      },
    },
    readWord,
  );
  const tokens = tokenSlice(accumulator.state, {
    start: startState.index,
    endExclusive: accumulator.syntaxEndIndex,
  });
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
    nextState: accumulator.state,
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

function readCommandSyntax(
  initial: SimpleCommandAccumulator,
  readWord: ReadWord,
): SimpleCommandAccumulator {
  return loop(initial, (progress) => {
    const current = { ...progress, state: skipTrivia(progress.state, 'inline') };
    const token = currentToken(current.state);

    if (current.state.stopped || isCommandBoundary(token) || token.kind === 'comment') {
      return done(current);
    }

    return again(readCommandPart(current, token, readWord));
  });
}

function readCommandPart(
  current: SimpleCommandAccumulator,
  token: Token,
  readWord: ReadWord,
): SimpleCommandAccumulator {
  if (isRedirectStart(current.state)) {
    return readRedirect(current, readWord);
  }

  if (
    token.kind === 'word' ||
    isProcessSubstitutionStart(current.state.source.tokens, current.state.index) ||
    (current.collected.commandName !== null &&
      isParenthesizedWordStart(current.state.source, current.state.index))
  ) {
    return readCommandWord(current, token, readWord);
  }

  return readUnexpectedToken(current, token);
}

function readRedirect(
  parts: SimpleCommandAccumulator,
  readWord: ReadWord,
): SimpleCommandAccumulator {
  const redirect = readRedirectNode(parts.state, readWord);

  return {
    ...parts,
    state: redirect.nextState,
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
    parseState: parts.state,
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
