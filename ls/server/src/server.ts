import {
	createConnection,
	ProposedFeatures,
	TextDocuments,
} from "vscode-languageserver/node";
import { TextDocument } from "vscode-languageserver-textdocument";
import { flushAnalysis } from "./server/flushAnalysis";
import { registerServerLifecycle } from "./server/lifecycle";
import { registerLanguageFeatures } from "./server/providers";
import { createServerState, type ServerContext } from "./server/state";
import { createIoState } from "./util/ioState";

function currentLanguageState(context: ServerContext) {
	flushAnalysis(context);
	const { analysis, workspace } = context.serverState.read();
	const { snapshot, diagnosticSnapshot } = analysis;
	const { showPrivateFunctions } = workspace;

	return { snapshot, diagnosticSnapshot, showPrivateFunctions };
}

function startServer(): void {
	const connection = createConnection(ProposedFeatures.all);
	const documents = new TextDocuments(TextDocument);
	const context: ServerContext = {
		connection,
		documents,
		serverState: createIoState(createServerState()),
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
