import type { ClassInstance } from '../zshHydrator/contracts';
import type { FunctionDefinitionNode, ListNode, SimpleCommandNode } from '../zshParser/ast';

export type ClassReferenceIssue = {
  readonly code:
    | 'class-reference-moved'
    | 'class-readonly-write'
    | 'class-argument-type'
    | 'class-owner-required'
    | 'class-reference-uninitialized';
  readonly message: string;
};

export type OwnerBinding = {
  readonly instance: ClassInstance | null;
  readonly className: string;
  readonly lifetime: 'owner' | 'moved' | 'maybe-moved' | 'maybe-uninitialized';
};

export type Move = {
  readonly from: string;
  readonly to: string | null;
  readonly instance: ClassInstance | null;
  readonly className: string;
  readonly position: {
    readonly offset: number;
    readonly list: ListNode;
    readonly scope: Scope;
    readonly conditional: { readonly list: ListNode; readonly offset: number } | null;
  };
};

export type Scope = FunctionDefinitionNode | SimpleCommandNode | null;

export type Site = {
  readonly lists: readonly ListNode[];
  readonly scope: Scope;
};

export type Ownership = {
  readonly moves: readonly Move[];
  readonly typedFunctions: boolean;
};
