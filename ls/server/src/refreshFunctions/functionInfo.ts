import type { FunctionParameter } from '../zshHydrator/contracts';

export type FunctionInfo = {
  readonly documentation: FunctionDocumentationView;
  readonly args: readonly FunctionParameter[];
};

export type FunctionDocumentationView = {
  readonly description: string;
  readonly reply: string;
  readonly return: string;
  readonly example: string;
};
