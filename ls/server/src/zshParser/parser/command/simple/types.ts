import type { Stack } from '../../../../util/stack';
import type {
  AssignNode,
  CommandNameNode,
  PrecommandModifierNode,
  RedirectNode,
  WordNode,
} from '../../../ast';
import type { ParseState } from '../../state/types';

/** 読んだ順に先頭へ追加し、完了時に一度だけ構文の出現順へ戻す。 */
export type CollectedSyntax = {
  readonly precommandModifiers: Stack<PrecommandModifierNode> | null;
  readonly prefixAssignments: Stack<AssignNode> | null;
  readonly commandName: CommandNameNode | null;
  readonly arguments: Stack<WordNode> | null;
  readonly redirects: Stack<RedirectNode> | null;
};

export type SimpleCommandAccumulator = {
  readonly collected: CollectedSyntax;
  readonly parseState: ParseState;
  readonly syntaxEndIndex: number;
};
