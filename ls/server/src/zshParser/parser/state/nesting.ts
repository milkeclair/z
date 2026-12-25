export type NestingState = {
  readonly depth: number;
  readonly limit: number;
};

type NestingStep =
  | {
      readonly kind: 'enter';
      readonly next: NestingState;
    }
  | {
      readonly kind: 'limit';
    };

export function enterNesting(nesting: NestingState): NestingStep {
  return nesting.depth >= nesting.limit
    ? { kind: 'limit' }
    : { kind: 'enter', next: { ...nesting, depth: nesting.depth + 1 } };
}
