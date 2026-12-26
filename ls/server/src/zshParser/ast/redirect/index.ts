import type { BaseNode } from '../common/base';
import type { WordNode } from '../word';
import type { HereDocumentNode } from './hereDocument';

export type { HereDocumentNode } from './hereDocument';

export type RedirectNode = BaseNode<'redirect'> & {
  readonly operator: string;
  readonly target: WordNode | null;
  readonly hereDocument: HereDocumentNode | null;
};
