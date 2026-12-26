import type { OperatorKind, Token } from '../../../token';
import { emptyHereDocs, type HereDocumentQueue } from './hereDocumentQueue';

export type LexicalKind =
  'command' | 'array' | 'word' | 'parameter' | 'arithmetic' | 'math' | 'condition';

export type LexicalContext = {
  readonly kind: LexicalKind;
  readonly close: OperatorKind | null;
  readonly previous: Token | null;
  readonly hereDocuments: HereDocumentQueue;
  readonly parent: LexicalContext | null;
};

export function createLexicalContext(): LexicalContext {
  return {
    kind: 'command',
    close: null,
    previous: null,
    hereDocuments: emptyHereDocs(),
    parent: null,
  };
}
