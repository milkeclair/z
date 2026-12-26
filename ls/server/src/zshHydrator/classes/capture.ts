import type { FunctionDefinitionNode, SimpleCommandNode } from '../../zshParser/ast';
import type { SourceRange } from '../../zshParser/source/location';
import type { methodReceivers } from './method';
import type { ClassDefinition, ClassInformation, ClassMethodAccess } from './types';

export type Member = {
  readonly node: SimpleCommandNode;
  readonly information: Extract<ClassInformation, { kind: 'classAttribute' | 'classMethod' }>;
};

export type Definition = {
  readonly node: SimpleCommandNode;
  readonly name: string;
  readonly members: readonly Member[];
  readonly failed: boolean;
};

type MethodCapture = {
  readonly kind: 'method';
  readonly definition: Definition;
  readonly node: SimpleCommandNode;
  readonly name: string;
  readonly access: ClassMethodAccess;
  readonly depth: number;
};

export type Capture =
  | {
      readonly kind: 'definition';
      readonly definition: Definition;
    }
  | MethodCapture
  | {
      readonly kind: 'rejected';
      readonly outer: Capture | undefined;
      readonly methodDepth: number | null;
    };

export type State = {
  readonly receiverAccess: ReturnType<typeof methodReceivers>;
  readonly captures: ReadonlyMap<FunctionDefinitionNode | undefined, Capture>;
  readonly information: Map<number, ClassInformation | null>;
  readonly published: ReadonlyMap<FunctionDefinitionNode | undefined, ReadonlySet<string>>;
};

export type ClassDirective = {
  readonly command: SimpleCommandNode;
  readonly name: string;
  readonly args: readonly (string | null)[];
  readonly scope: FunctionDefinitionNode | undefined;
  readonly position: { readonly depth: number; readonly standalone: boolean };
};

export type FinishDefinitionInput = {
  readonly collection: State;
  readonly scope: FunctionDefinitionNode | undefined;
  readonly capture: Extract<Capture, { kind: 'definition' | 'method' }>;
  readonly end: SourceRange;
  readonly status: ClassDefinition['publication'];
};

export type CollectCommandInput = {
  readonly command: SimpleCommandNode;
  readonly depth: number;
  readonly scope: FunctionDefinitionNode | undefined;
  readonly isStandalone: boolean;
  readonly collection: State;
};
