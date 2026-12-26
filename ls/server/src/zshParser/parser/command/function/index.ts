import type { FunctionBodyNode, FunctionDefinitionNode } from '../../../ast';
import { enclosingRange } from '../../../source/enclosingRange';
import { rangeFromTokens } from '../../../source/rangeFromTokens';
import { isOperator } from '../../../token';
import type { CommandReaders } from '../../readers';
import { readTrailingRedirects } from '../../redirect';
import { currentToken, tokenSlice } from '../../state/cursor';
import { addDiagnostic } from '../../state/diagnostic';
import { skipCommandTerm } from '../../state/skipCommandTerm';
import { skipTrivia } from '../../state/trivia';
import type { NodeResult, ReadInput } from '../../state/types';
import { startsFunctionDefinition } from './detect';
import { leadingDocBlock } from './docBlock';
import { readFunctionHeader } from './header';

/** 関数定義の開始として認識できた場合だけ、ヘッダと本体を解析する。 */
export function parseFunctionDefinition({
  startState,
  context,
}: ReadInput<{
  readonly context: Pick<CommandReaders, 'parseNestedCommand' | 'readWord'>;
}>): NodeResult<FunctionDefinitionNode> | null {
  if (!startsFunctionDefinition(startState)) {
    return null;
  }

  const startIndex = startState.index;
  const headerResult = readFunctionHeader(startState);
  const body = readFunctionBody({
    startState: skipCommandTerm(headerResult.nextState),
    parseNestedCommand: context.parseNestedCommand,
  });
  const postBodyRedirects = readTrailingRedirects({
    startState: body.nextState,
    readWord: context.readWord,
    owner: 'command',
  });

  const tokens = tokenSlice(postBodyRedirects.nextState, { start: startIndex });
  const functionRange = enclosingRange(rangeFromTokens(tokens, body.node.range), [
    body.node,
    ...postBodyRedirects.redirects,
  ]);
  const leadingDoc = leadingDocBlock({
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
  parseNestedCommand,
}: ReadInput<{
  readonly parseNestedCommand: CommandReaders['parseNestedCommand'];
}>): NodeResult<FunctionBodyNode> {
  const current = skipTrivia(startState);
  const token = currentToken(current);

  if (token.kind === 'eof' || token.kind === 'newline' || isOperator(token, 'semicolon')) {
    return {
      node: { kind: 'unknown', range: token.range, reason: 'missingFunctionBody' },
      nextState: addDiagnostic({
        parseState: current,
        kind: 'missingFunctionBody',
        message: 'Missing function body',
        tokens: [token],
      }),
    };
  } else {
    return parseNestedCommand(current, 'enclosing');
  }
}
