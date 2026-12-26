import type { CompletionItem, CompletionList } from 'vscode-languageserver/node';

type CompletionResponse = CompletionItem[] | CompletionList | null | undefined;

function items(response: CompletionResponse): CompletionItem[] {
  return Array.isArray(response) ? response : (response?.items ?? []);
}

function atLabel(response: CompletionResponse, label: string): CompletionItem | undefined {
  return items(response).find((item) => item.label === label);
}

export const CompletionFixture = { items, atLabel };
