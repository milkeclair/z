import { expect } from 'vitest';
import { DocumentDiagnosticRequest } from 'vscode-languageserver/node';
import { type createLspClient, withRequestTimeout } from './client';

function request(connection: ReturnType<typeof createLspClient>['connection'], uri: string) {
  return () =>
    withRequestTimeout(
      connection.sendRequest(DocumentDiagnosticRequest.type, { textDocument: { uri } }),
    );
}

function reportAt<Report extends { readonly uri: string }>(
  items: readonly Report[],
  uri: string,
): Report | undefined {
  return items.find((item) => item.uri === uri);
}

async function waitForRefresh(client: { readonly refreshRequests: readonly string[] }) {
  await expect.poll(() => client.refreshRequests.length).toBeGreaterThan(0);
}

export const DiagnosticFixture = { request, reportAt, waitForRefresh };
