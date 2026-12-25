import type { HereDocDelimiter } from '../../../zshGrammar/hereDocument';
import type { SourceRange } from '../../source/location';
import type { BaseNode } from '../common/base';

export type HereDocumentNode = BaseNode<'hereDocument'> & {
  readonly raw: string;
  readonly header: HereDocDelimiter;
  readonly close: SourceRange | null;
};
