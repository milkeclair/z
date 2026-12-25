import type { EofNode, FileNode } from '../../ast';
import type { Token } from '../../lexer';
import { rangeFromTokens } from '../../source/rangeFromTokens';
import { parseCommand } from '../command';
import { collectDiagnostics, type ParserDiagnostic } from '../diagnostic';
import { parseList } from '../list';
import type { CommandReaders, ReadCommand } from '../readers';
import { createParseState } from '../state/create';
import type { ParseOptions, ParseStateOptions } from '../state/types';
import { readWordNode } from '../word';

type ParseResult = {
  readonly ast: FileNode;
  readonly tokens: readonly Token[];
  readonly diagnostics: readonly ParserDiagnostic[];
};

export function parse(tokens: readonly Token[], options: ParseOptions = {}): ParseResult {
  return parseWithContext(tokens, options);
}

function parseWithContext(tokens: readonly Token[], options: ParseStateOptions): ParseResult {
  const rootState = createParseState(tokens, options);
  const readCommand: ReadCommand = (commandState) =>
    parseCommand({ startState: commandState, context, redirectOwner: 'command' });
  const context: CommandReaders = {
    parseNestedList: (nestedState, isEnd) =>
      parseList({ startState: nestedState, isEnd, readCommand }),
    parseNestedCommand: (nestedState, redirectOwner) =>
      parseCommand({ startState: nestedState, redirectOwner, context }),
    readWord: (wordState) => readWordNode(wordState, parseWithContext),
  };
  const bodyResult = context.parseNestedList(rootState, isFileEnd);
  const eof: EofNode = { kind: 'eof', range: bodyResult.nextState.source.eof.range };

  const allTokens = bodyResult.nextState.source.tokens;
  const fileRange = rangeFromTokens(allTokens, eof.range);

  return {
    ast: {
      kind: 'file',
      range: fileRange,
      path: options.path ?? rootState.source.sourceFile,
      syntax: { body: bodyResult.node, eof },
      comments: bodyResult.nextState.observations.comments.comments,
    },
    tokens: allTokens,
    diagnostics: collectDiagnostics(bodyResult.nextState.observations.diagnostics),
  };
}

function isFileEnd(token: Token): boolean {
  return token.kind === 'eof';
}
