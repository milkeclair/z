import type { Connection, TextDocuments } from "vscode-languageserver/node";
import type { TextDocument } from "vscode-languageserver-textdocument";
import type { PendingAnalysis } from "../connection/analysis";
import { emptyShellEnvironment } from "../diagnostics/emptyShellEnvironment";
import type { ShellEnvironment } from "../diagnostics/environment";
import {
	createDiagnosticSnapshot,
	type DiagnosticSnapshot,
} from "../diagnostics/snapshot";
import { createFunctionSnapshot } from "../refreshFunctions/createFunctionSnapshot";
import type { FunctionSnapshot } from "../refreshFunctions/main";
import type { IoState } from "../util/ioState";

type ServerState = {
	readonly analysis: {
		readonly snapshot: FunctionSnapshot;
		readonly diagnosticSnapshot: DiagnosticSnapshot;
		readonly environment: ShellEnvironment;
	};
	readonly workspace: {
		readonly projectRoot: string;
		readonly workspaceRoot: string;
		readonly showPrivateFunctions: boolean;
	};
	readonly client: {
		readonly supportsRefresh: boolean;
		readonly supportsWatchRegistration: boolean;
		readonly watcherReady: boolean;
	};
	readonly lifecycle: {
		readonly stopped: boolean;
		readonly stopRescan: (() => void) | undefined;
	};
	readonly schedule: {
		readonly pendingAnalysis: PendingAnalysis | null;
		readonly analysisTimer: ReturnType<typeof setTimeout> | undefined;
		readonly diagnosticsTimer: ReturnType<typeof setTimeout> | undefined;
	};
};

export type ServerContext = {
	readonly connection: Connection;
	readonly documents: TextDocuments<TextDocument>;
	readonly serverState: IoState<ServerState>;
};

export function createServerState(): ServerState {
	return {
		analysis: {
			snapshot: createFunctionSnapshot(),
			diagnosticSnapshot: createDiagnosticSnapshot(),
			environment: emptyShellEnvironment(),
		},
		workspace: {
			projectRoot: "",
			workspaceRoot: "",
			showPrivateFunctions: false,
		},
		client: {
			supportsRefresh: false,
			supportsWatchRegistration: false,
			watcherReady: false,
		},
		lifecycle: { stopped: false, stopRescan: undefined },
		schedule: {
			pendingAnalysis: null,
			analysisTimer: undefined,
			diagnosticsTimer: undefined,
		},
	};
}
