import type { BaseNode } from '../common/base';
import type { WordNode } from '../word';

export type CommandNameNode = BaseNode<'commandName'> & {
  readonly value: string;
  readonly word: WordNode;
};
