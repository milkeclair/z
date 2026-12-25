import type { SourceRange } from '../../lexer';
import type { HereDocDelimiter } from '../../lexer/hereDocument';
import type { BaseNode } from '../base';

export type HereDocumentNode = BaseNode<'hereDocument'> & {
  readonly raw: string;
  readonly header: HereDocDelimiter;
  readonly close: SourceRange | null;
};
