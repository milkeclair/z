import type { HereDocDelimiter } from '../../lexer/hereDocument';
import type { SourceRange } from '../../source/location';
import type { BaseNode } from '../base';

export type HereDocumentNode = BaseNode<'hereDocument'> & {
  readonly raw: string;
  readonly header: HereDocDelimiter;
  readonly close: SourceRange | null;
};
