import { createConnection, ProposedFeatures, TextDocuments } from 'vscode-languageserver/node';
import { TextDocument } from 'vscode-languageserver-textdocument';
import { requestAnalysis } from './server/analysis';
import { registerServerLifecycle } from './server/lifecycle';
import { registerLanguageFeatures } from './server/providers';
import { createServerState, type ServerContext } from './server/state';
import { createIoState } from './util/ioState';

function currentLanguageState(context: ServerContext) {
  requestAnalysis(context, { kind: 'flush' });
  const { analysis, client } = context.sessionState.read();

  return {
    snapshot: analysis.snapshot,
    diagnosticSnapshot: analysis.diagnosticSnapshot,
    showPrivateFunctions: client.showPrivateFunctions,
  };
}

function startServer(): void {
  const connection = createConnection(ProposedFeatures.all);
  const documents = new TextDocuments(TextDocument);
  const context: ServerContext = {
    connection,
    documents,
    sessionState: createIoState(createServerState()),
  };

  registerServerLifecycle(context);
  registerLanguageFeatures({
    connection,
    documents,
    currentState: () => currentLanguageState(context),
  });

  documents.listen(connection);
  connection.listen();
}

startServer();
