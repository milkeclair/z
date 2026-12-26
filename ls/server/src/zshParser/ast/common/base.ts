import type { SourceRange } from '../../source/location';

export type BaseNode<Kind extends string> = {
  readonly kind: Kind;
  readonly range: SourceRange;
};
