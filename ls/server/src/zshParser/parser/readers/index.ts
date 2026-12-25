import type { CommandNode, FileNode, WordNode } from '../../ast';
import type { Token } from '../../lexer';
import type { ParserDiagnostic } from '../diagnostic';
import type { ParseList } from '../list/types';
import type { NodeResult, ParseState } from '../state';
import type { ParseStateOptions } from '../state/types';

export type ReadWord = (state: ParseState) => NodeResult<WordNode>;

export type ParseSubstitution = (
  tokens: readonly Token[],
  options: ParseStateOptions,
) => {
  readonly ast: FileNode;
  readonly diagnostics: readonly ParserDiagnostic[];
};

/** リストやパイプラインは完全なコマンドを読む操作だけを必要とする。 */
export type ReadCommand = (state: ParseState) => NodeResult<CommandNode>;

/** コマンド本体の後続リダイレクトを、どの構文が所有するか。 */
export type RedirectOwner = 'command' | 'enclosing';

export type CommandReaders = {
  readonly parseNestedList: ParseList;
  readonly parseNestedCommand: (
    state: ParseState,
    redirectOwner: RedirectOwner,
  ) => NodeResult<CommandNode>;
  readonly readWord: ReadWord;
};
