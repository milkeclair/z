import type { CommandNode } from '../../ast';
import { isOperator } from '../../lexer/token';
import { isCommandBoundary } from '../boundary';
import type { ParserContext } from '../context';
import type { NodeResult, ParseState } from '../state';
import { addDiagnostic, currentToken, skipTrivia } from '../state';
import { enterNesting } from '../state/nesting';
import { isCompoundStart, parseCompoundCommand } from './compound';
import { isFunctionDefinitionStart, parseFunctionDefinition } from './function';
import { parseGroupCommand } from './group';
import { parseOpaqueCommandIfStart } from './opaque';
import { parseSimpleCommand } from './simple';
import { parseSubshellCommand } from './subshell';
import { createUnknownCommand } from './unknown';

export function parseCommand(input: {
  readonly state: ParseState;
  readonly context: ParserContext;
  readonly readPostBodyRedirects?: boolean;
}): NodeResult<CommandNode> {
  const state = skipTrivia(input.state);
  const nesting = enterNesting(state.nesting);

  if (state.stopped || nesting.kind === 'limit') {
    const diagnosed = state.stopped
      ? state
      : addDiagnostic({
          state,
          kind: 'nestingLimitExceeded',
          message: 'Parser nesting limit exceeded',
          tokens: [currentToken(state)],
        });

    return {
      node: {
        kind: 'unknown',
        reason: 'nestingLimitExceeded',
        range: { start: currentToken(state).range.start, end: state.source.eof.range.end },
      },
      state: { ...diagnosed, stopped: true, index: state.source.tokens.length - 1 },
    };
  }

  const result = parseCommandInside({ ...input, state: { ...state, nesting: nesting.state } });

  return { node: result.node, state: { ...result.state, nesting: state.nesting } };
}

function parseCommandInside({
  state,
  context,
  readPostBodyRedirects = true,
}: {
  readonly state: ParseState;
  readonly context: ParserContext;
  readonly readPostBodyRedirects?: boolean;
}): NodeResult<CommandNode> {
  const current = skipTrivia(state);
  const token = currentToken(current);

  if (token.kind === 'eof') {
    return createUnknownCommand(current, token, 'Unexpected EOF in command');
  } else if (isOperator(token, 'rightBrace') || isOperator(token, 'rightParen')) {
    return createUnknownCommand(current, token, `Unexpected token in command: ${token.value}`, {
      consume: false,
    });
  } else if (isCommandBoundary(token)) {
    return createUnknownCommand(current, token, `Unexpected token in command: ${token.value}`);
  } else if (isFunctionDefinitionStart(current)) {
    return parseFunctionDefinition({
      state: current,
      parseBodyCommand: (bodyState) => context.parseNestedCommand(bodyState, false),
      readWord: context.readWord,
    });
  } else if (isOperator(token, 'leftBrace')) {
    return parseGroupCommand({
      state: current,
      context,
      readPostBodyRedirects,
    });
  } else if (isOperator(token, 'leftParen')) {
    return parseSubshellCommand({
      state: current,
      context,
      readPostBodyRedirects,
    });
  } else if (isCompoundStart(token)) {
    return parseCompoundCommand({ state: current, context, readPostBodyRedirects });
  } else {
    const opaqueCommand = parseOpaqueCommandIfStart({
      state: current,
      readPostBodyRedirects,
      readWord: context.readWord,
    });

    if (opaqueCommand) {
      return opaqueCommand;
    } else {
      return parseSimpleCommand(current, context.readWord);
    }
  }
}
