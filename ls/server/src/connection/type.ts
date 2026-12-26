import type { TextDocuments } from 'vscode-languageserver/node';
import type { TextDocument } from 'vscode-languageserver-textdocument';
import type { CodeProgram } from '../embeddedCode/program';
import type { FunctionSnapshot } from '../refreshFunctions/main';

export type LanguageFeatureRequest<Params> = {
  readonly params: Params;
  readonly documents: Pick<TextDocuments<TextDocument>, 'get'>;
  readonly snapshot: Pick<FunctionSnapshot, 'documents' | 'targets'>;
  readonly programs?: readonly CodeProgram[];
};

export type HoverContent = {
  readonly contents: {
    kind: 'markdown';
    value: string;
  };
};

export type CompletionReference = {
  readonly uri: string;
  readonly name: string;
  readonly offset: number;
  readonly local?: true;
};
