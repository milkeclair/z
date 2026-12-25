import type {
  CaseCommandNode,
  ForCommandNode,
  ForeachCommandNode,
  IfCommandNode,
  RepeatCommandNode,
  SelectCommandNode,
  UntilCommandNode,
  WhileCommandNode,
} from '../../../ast';
import type { ParseList } from '../../list/types';
import type { ReadWord } from '../../readers';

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
