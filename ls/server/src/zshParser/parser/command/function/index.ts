import type { FunctionBodyNode, FunctionDefinitionNode, UnknownNode } from '../../../ast';
import type { Token } from '../../../lexer';
import { enclosingRange } from '../../../source/enclosingRange';
import { rangeFromTokens } from '../../../source/rangeFromTokens';
import { isOperator } from '../../../token';
import type { ReadCommand, ReadWord } from '../../readers';
import { readPostCommandRedirects } from '../../redirect';
import type { NodeResult, ParseState } from '../../state';
import { addDiagnostic, currentToken, skipTrivia, tokenSlice } from '../../state';
import { skipCommandTerm } from '../term';
import { isFunctionDefinitionStart } from './detect';
import { createLeadingDocBlock } from './docBlock';
import { readFunctionHeader } from './header';

export { isFunctionDefinitionStart };

export function parseFunctionDefinition({
  state,
  parseBodyCommand,
  readWord,
}: {
  readonly state: ParseState;
  readonly parseBodyCommand: ReadCommand;
  readonly readWord: ReadWord;
}): NodeResult<FunctionDefinitionNode> {
  const startState = skipTrivia(state);
  const startIndex = startState.index;
  const headerResult = readFunctionHeader(startState);
  const body = readFunctionBody({
    state: skipCommandTerm(headerResult.nextState),
    parseBodyCommand,
  });
  const postBodyRedirects = readPostCommandRedirects({
    state: body.nextState,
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
  state,
  parseBodyCommand,
}: {
  readonly state: ParseState;
  readonly parseBodyCommand: ReadCommand;
}): NodeResult<FunctionBodyNode> {
  const current = skipTrivia(state);
  const token = currentToken(current);

  if (token.kind === 'eof' || token.kind === 'newline' || isOperator(token, 'semicolon')) {
    return createMissingFunctionBody(current, token);
  } else {
    return parseBodyCommand(current);
  }
}

function createMissingFunctionBody(state: ParseState, token: Token): NodeResult<UnknownNode> {
  const diagnosed = addDiagnostic({
    state,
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
