import type { FileNode } from '../../ast';
import type { Token } from '../../lexer';
import { rangeFromTokens } from '../../source/rangeFromTokens';
import { parseCommand } from '../command';
import type { ParserContext } from '../context';
import type { ParserDiagnostic } from '../diagnostic';
import { createEofNode } from '../eof';
import { parseList } from '../list';
import type { ParseOptions } from '../state';
import { createParseState } from '../state';
import type { ParseStateOptions } from '../state/types';
import { readWordNode } from '../word';

export type ParseResult = {
  readonly ast: FileNode;
  readonly tokens: readonly Token[];
  readonly diagnostics: readonly ParserDiagnostic[];
};

export function parse(tokens: readonly Token[], options: ParseOptions = {}): ParseResult {
  return parseWithContext(tokens, options);
}

function parseWithContext(tokens: readonly Token[], options: ParseStateOptions): ParseResult {
  const state = createParseState(tokens, options);
  const context: ParserContext = {
    parseNestedList: (nestedState, isEnd) => parseList(nestedState, isEnd, context),
    parseNestedCommand: (nestedState, readPostBodyRedirects) =>
      parseCommand({ state: nestedState, readPostBodyRedirects, context }),
    readWord: (wordState) => readWordNode(wordState, parseWithContext),
  };
  const bodyResult = context.parseNestedList(state, isFileEnd);
  const eof = createEofNode(bodyResult.state.source.eof);
  const allTokens = bodyResult.state.source.tokens;
  const fileRange = rangeFromTokens(allTokens, eof.range);

  return {
    ast: {
      kind: 'file',
      range: fileRange,
      path: options.path ?? state.source.sourceFile,
      body: bodyResult.node,
      comments: bodyResult.state.observations.comments.comments,
      eof,
    },
    tokens: allTokens,
    diagnostics: bodyResult.state.observations.diagnostics,
  };
}

export type { ParseOptions, ParserDiagnostic };

function isFileEnd(token: Token): boolean {
  return token.kind === 'eof';
}
