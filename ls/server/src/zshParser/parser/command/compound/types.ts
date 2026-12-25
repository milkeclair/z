import type {
  CaseCommandNode,
  CompoundCommandNode,
  ForCommandNode,
  ForeachCommandNode,
  IfCommandNode,
  RepeatCommandNode,
  SelectCommandNode,
  UntilCommandNode,
  WhileCommandNode,
} from '../../../ast';
import type { Token } from '../../../lexer';
import type { ParseList } from '../../list/types';
import type { CommandReaders, ReadWord, RedirectOwner } from '../../readers';
import type { NodeResult, ReadInput } from '../../state/types';

export type CompoundContents =
  | Pick<IfCommandNode, 'kind' | 'branches' | 'elseBody'>
  | Pick<WhileCommandNode | UntilCommandNode, 'kind' | 'condition' | 'body'>
  | Pick<ForCommandNode | SelectCommandNode | ForeachCommandNode, 'kind' | 'header' | 'body'>
  | Pick<RepeatCommandNode, 'kind' | 'count' | 'body'>
  | Pick<CaseCommandNode, 'kind' | 'subject' | 'arms'>;

/** 複合コマンドの本体が利用する構文読取操作。 */
export type CompoundReaders = {
  readonly readList: ParseList;
  readonly readWord: ReadWord;
};

export type CompoundInput = ReadInput<{
  readonly context: CommandReaders;
  readonly redirectOwner: RedirectOwner;
}>;

/** 複合コマンドの開始語に対応する本体・終端と、存在する場合の短縮形式。 */
export type CompoundRule = {
  readonly close: 'fi' | 'esac' | 'end' | 'done';
  readonly read: (
    input: ReadInput<CompoundReaders & { readonly opening: Token }>,
  ) => NodeResult<CompoundContents>;
  readonly readShortcut?: (input: CompoundInput) => NodeResult<CompoundCommandNode> | null;
};
