export const NAMED_ARG_POSITION = -1;

export type FunctionArgument = {
  readonly position: number;
  readonly name: string;
  readonly optional: boolean;
  readonly isNamed: boolean;
  readonly valueType?: 'code';
  readonly literalValues?: readonly string[];
};

export type FunctionInfo = {
  readonly documentation: FunctionDocumentationView;
  readonly name: string;
  readonly file: string;
  readonly line: number;
  readonly args: readonly FunctionArgument[];
};

export type FunctionDocumentationView = {
  readonly description: string;
  readonly parameters: readonly {
    readonly name: string;
    readonly description: string;
  }[];
  readonly reply: string;
  readonly return: string;
  readonly example: string;
};
