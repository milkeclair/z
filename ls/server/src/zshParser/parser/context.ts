import type { CommandNode, FileNode, WordNode } from '../ast';
import type { Token } from '../lexer';
import type { ParserDiagnostic } from './diagnostic';
import type { ParseList } from './list/types';
import type { NodeResult, ParseState } from './state';
import type { ParseStateOptions } from './state/types';

export type ReadWord = (state: ParseState) => NodeResult<WordNode>;

export type ParseSubstitution = (
  tokens: readonly Token[],
  options: ParseStateOptions,
) => {
  readonly ast: FileNode;
  readonly diagnostics: readonly ParserDiagnostic[];
};

export type ParserContext = {
  readonly parseNestedList: ParseList;
  readonly parseNestedCommand: (
    state: ParseState,
    readPostBodyRedirects: boolean,
  ) => NodeResult<CommandNode>;
  readonly readWord: ReadWord;
};
