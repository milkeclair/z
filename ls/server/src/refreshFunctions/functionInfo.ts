type ArgumentDetails = {
  readonly optional: boolean;
  readonly description: string;
  // nullはコード型の指定なし、空配列は除外値のないコード引数。
  readonly code: readonly string[] | null;
};

export type FunctionArgument = ArgumentDetails &
  (
    | { readonly kind: 'named'; readonly name: string }
    | { readonly kind: 'positional'; readonly position: number }
    | { readonly kind: 'rest'; readonly name: '@' | '*' }
  );

export type FunctionInfo = {
  readonly documentation: FunctionDocumentationView;
  readonly file: string;
  readonly line: number;
  readonly args: readonly FunctionArgument[];
};

export type FunctionDocumentationView = {
  readonly description: string;
  readonly reply: string;
  readonly return: string;
  readonly example: string;
};
