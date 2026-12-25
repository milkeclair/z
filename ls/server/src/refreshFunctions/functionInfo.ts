import type { FunctionParameter } from '../zshHydrator';

export type FunctionInfo = {
  readonly documentation: FunctionDocumentationView;
  readonly file: string;
  readonly line: number;
  readonly args: readonly FunctionParameter[];
};

export type FunctionDocumentationView = {
  readonly description: string;
  readonly reply: string;
  readonly return: string;
  readonly example: string;
};
