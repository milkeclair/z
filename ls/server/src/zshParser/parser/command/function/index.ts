import type {
  CommandNode,
  FunctionBodyNode,
  FunctionDefinitionNode,
  UnknownNode,
} from '../../../ast';
import type { Token } from '../../../lexer';
import { isOperator } from '../../../lexer/token';
import { enclosingRange } from '../../../source/enclosingRange';
import { rangeFromTokens } from '../../../source/rangeFromTokens';
import type { ReadWord } from '../../context';
import { readPostCommandRedirects } from '../../redirect';
import type { NodeResult, ParseState } from '../../state';
import { addDiagnostic, currentToken, skipTrivia, tokenSlice } from '../../state';
import { skipCommandTerm } from '../term';
import { isFunctionDefinitionStart } from './detect';
import { createLeadingDocBlock } from './docBlock';
import { readFunctionHeader } from './header';

type ParseCommand = (state: ParseState) => NodeResult<CommandNode>;

export { isFunctionDefinitionStart };

export function parseFunctionDefinition({
  state,
  parseBodyCommand,
  readWord,
}: {
  readonly state: ParseState;
  readonly parseBodyCommand: ParseCommand;
  readonly readWord: ReadWord;
}): NodeResult<FunctionDefinitionNode> {
  const startState = skipTrivia(state);
  const startIndex = startState.index;
  const headerResult = readFunctionHeader(startState);
  const body = readFunctionBody({
    state: skipCommandTerm(headerResult.state),
    parseBodyCommand,
  });
  const postBodyRedirects = readPostCommandRedirects(body.state, readWord);

  const tokens = tokenSlice(postBodyRedirects.state, startIndex, postBodyRedirects.state.index);
  const functionRange = enclosingRange(rangeFromTokens(tokens, body.node.range), [
    body.node,
    ...postBodyRedirects.redirects,
  ]);
  const leadingDoc = createLeadingDocBlock({
    context: postBodyRedirects.state.observations.comments,
    tokens: postBodyRedirects.state.source.tokens,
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
    state: postBodyRedirects.state,
  };
}

function readFunctionBody({
  state,
  parseBodyCommand,
}: {
  readonly state: ParseState;
  readonly parseBodyCommand: ParseCommand;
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
    state: diagnosed,
  };
}
