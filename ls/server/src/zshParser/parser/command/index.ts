import type { CommandNode } from '../../ast';
import { isOperator } from '../../token';
import { isCommandBoundary } from '../boundary/command';
import type { CommandReaders, RedirectOwner } from '../readers';
import { currentToken } from '../state/cursor';
import { addDiagnostic } from '../state/diagnostic';
import { enterNesting } from '../state/nesting';
import { skipTrivia } from '../state/trivia';
import type { NodeResult, ReadInput } from '../state/types';
import { isCompoundStart, parseCompoundCommand } from './compound';
import { isFunctionDefinitionStart, parseFunctionDefinition } from './function';
import { parseGroupCommand } from './group';
import { parseOpaqueCommandIfStart } from './opaque';
import { parseSimpleCommand } from './simple';
import { parseSubshellCommand } from './subshell';
import { createUnknownCommand } from './unknown';

export function parseCommand(
  input: ReadInput<{
    readonly context: CommandReaders;
    readonly redirectOwner?: RedirectOwner;
  }>,
): NodeResult<CommandNode> {
  const commandStart = skipTrivia(input.startState);
  const nesting = enterNesting(commandStart.nesting);

  if (commandStart.stopped || nesting.kind === 'limit') {
    const diagnosed = commandStart.stopped
      ? commandStart
      : addDiagnostic({
          parseState: commandStart,
          kind: 'nestingLimitExceeded',
          message: 'Parser nesting limit exceeded',
          tokens: [currentToken(commandStart)],
        });

    return {
      node: {
        kind: 'unknown',
        reason: 'nestingLimitExceeded',
        range: {
          start: currentToken(commandStart).range.start,
          end: commandStart.source.eof.range.end,
        },
      },
      nextState: { ...diagnosed, stopped: true, index: commandStart.source.tokens.length - 1 },
    };
  }

  const result = parseCommandInside({
    ...input,
    startState: { ...commandStart, nesting: nesting.next },
  });

  return { node: result.node, nextState: { ...result.nextState, nesting: commandStart.nesting } };
}

function parseCommandInside({
  startState,
  context,
  redirectOwner = 'command',
}: ReadInput<{
  readonly context: CommandReaders;
  readonly redirectOwner?: RedirectOwner;
}>): NodeResult<CommandNode> {
  const current = startState;
  const token = currentToken(current);

  if (token.kind === 'eof') {
    return createUnknownCommand(current, { message: 'Unexpected EOF in command' });
  } else if (isOperator(token, 'rightBrace') || isOperator(token, 'rightParen')) {
    return createUnknownCommand(current, {
      message: `Unexpected token in command: ${token.value}`,
      consume: false,
    });
  } else if (isCommandBoundary(token)) {
    return createUnknownCommand(current, {
      message: `Unexpected token in command: ${token.value}`,
    });
  } else if (isFunctionDefinitionStart(current)) {
    return parseFunctionDefinition({
      startState: current,
      parseBodyCommand: (bodyState) => context.parseNestedCommand(bodyState, 'enclosing'),
      readWord: context.readWord,
    });
  } else if (isOperator(token, 'leftBrace')) {
    return parseGroupCommand({
      startState: current,
      context,
      redirectOwner,
    });
  } else if (isOperator(token, 'leftParen')) {
    return parseSubshellCommand({
      startState: current,
      context,
      redirectOwner,
    });
  } else if (isCompoundStart(token)) {
    return parseCompoundCommand({ startState: current, context, redirectOwner });
  } else {
    const opaqueCommand = parseOpaqueCommandIfStart({
      startState: current,
      redirectOwner,
      readWord: context.readWord,
    });

    if (opaqueCommand) {
      return opaqueCommand;
    } else {
      return parseSimpleCommand(current, context.readWord);
    }
  }
}
