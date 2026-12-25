import type { FunctionBodyNode, FunctionDefinitionNode, UnknownNode } from '../../../ast';
import type { Token } from '../../../lexer';
import { enclosingRange } from '../../../source/enclosingRange';
import { rangeFromTokens } from '../../../source/rangeFromTokens';
import { isOperator } from '../../../token';
import type { ReadCommand, ReadWord } from '../../readers';
import { readTrailingRedirects } from '../../redirect';
import { currentToken, tokenSlice } from '../../state/cursor';
import { addDiagnostic } from '../../state/diagnostic';
import { skipCommandTerm } from '../../state/skipCommandTerm';
import { skipTrivia } from '../../state/trivia';
import type { NodeResult, ParseState, ReadInput } from '../../state/types';
import { isFunctionDefinitionStart } from './detect';
import { createLeadingDocBlock } from './docBlock';
import { readFunctionHeader } from './header';

export { isFunctionDefinitionStart };

export function parseFunctionDefinition({
  startState,
  parseBodyCommand,
  readWord,
}: ReadInput<{
  readonly parseBodyCommand: ReadCommand;
  readonly readWord: ReadWord;
}>): NodeResult<FunctionDefinitionNode> {
  const functionStart = skipTrivia(startState);
  const startIndex = functionStart.index;
  const headerResult = readFunctionHeader(functionStart);
  const body = readFunctionBody({
    startState: skipCommandTerm(headerResult.nextState),
    parseBodyCommand,
  });
  const postBodyRedirects = readTrailingRedirects({
    startState: body.nextState,
    readWord,
    owner: 'command',
  });

  const tokens = tokenSlice(postBodyRedirects.nextState, { start: startIndex });
  const functionRange = enclosingRange(rangeFromTokens(tokens, body.node.range), [
    body.node,
    ...postBodyRedirects.redirects,
  ]);
  const leadingDoc = createLeadingDocBlock({
    context: postBodyRedirects.nextState.observations.comments,
    tokens: postBodyRedirects.nextState.source.tokens,
    targetIndex: startIndex,
    targetRange: functionRange,
  });

  return {
    node: {
      kind: 'functionDefinition',
      range: functionRange,
      syntax: {
        header: headerResult.header,
        body: body.node,
        postBodyRedirects: postBodyRedirects.redirects,
      },
      leadingDoc,
    },
    nextState: postBodyRedirects.nextState,
  };
}

function readFunctionBody({
  startState,
  parseBodyCommand,
}: ReadInput<{
  readonly parseBodyCommand: ReadCommand;
}>): NodeResult<FunctionBodyNode> {
  const current = skipTrivia(startState);
  const token = currentToken(current);

  if (token.kind === 'eof' || token.kind === 'newline' || isOperator(token, 'semicolon')) {
    return createMissingFunctionBody(current, token);
  } else {
    return parseBodyCommand(current);
  }
}

function createMissingFunctionBody(state: ParseState, token: Token): NodeResult<UnknownNode> {
  const diagnosed = addDiagnostic({
    parseState: state,
    kind: 'missingFunctionBody',
    message: 'Missing function body',
    tokens: [token],
  });

  return {
    node: {
      kind: 'unknown',
      range: token.range,
      reason: 'missingFunctionBody',
    },
    nextState: diagnosed,
  };
}
