import type { CommandNode } from '../../ast';
import { isOperator } from '../../token';
import { isCommandBoundary } from '../boundary/command';
import { descriptorWidth } from '../boundary/descriptorWidth';
import type { CommandReaders, RedirectOwner } from '../readers';
import { currentToken } from '../state/cursor';
import { addDiagnostic } from '../state/diagnostic';
import { enterNesting } from '../state/nesting';
import { skipTrivia } from '../state/trivia';
import type { NodeResult, ReadInput } from '../state/types';
import { parseCompoundCommand } from './compound';
import { parseFunctionDefinition } from './function';
import { parseGroupCommand } from './group';
import { parseOpaqueCommand } from './opaque';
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
  } else {
    return parseValidStart({ startState: current, context, redirectOwner });
  }
}

/** コマンドの開始が可能な位置で、より具体的な構文から順に試す。 */
function parseValidStart({
  startState,
  context,
  redirectOwner,
}: ReadInput<{
  readonly context: CommandReaders;
  readonly redirectOwner: RedirectOwner;
}>): NodeResult<CommandNode> {
  const current = startState;
  const token = currentToken(current);
  const definition = parseFunctionDefinition({ startState: current, context });

  if (definition) {
    return definition;
  } else if (
    isOperator(token, 'leftBrace') &&
    descriptorWidth(current.source.tokens, current.index) === 0
  ) {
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
  } else {
    return (
      parseCompoundCommand({ startState: current, context, redirectOwner }) ??
      parseOpaqueCommand({ startState: current, redirectOwner, readWord: context.readWord }) ??
      parseSimpleCommand(current, context.readWord)
    );
  }
}
