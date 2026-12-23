import type { InitializeParams } from "vscode-languageserver/node";

import {
	type FunctionSnapshot,
	refreshFunctionSnapshot,
} from "../refreshFunctions/main";
import { serverCapability } from "../serverCapability/main";
import { configuredProjectRoot } from "./configuredProjectRoot";
import { initializationSettings } from "./initializationSettings";
import { workspaceProjectRoot } from "./projectRoot";

export type ZlsSettings = {
	readonly zPath: string;
	readonly completion: {
		showPrivateFunctions: boolean;
	};
};

type Initialization = {
	readonly projectRoot: string;
	readonly workspaceRoot: string;
	readonly snapshot: FunctionSnapshot;

	readonly settings: ZlsSettings;
	readonly serverCapabilities: ReturnType<typeof serverCapability>;
};

export function zInitialize(params: InitializeParams): Initialization {
	const settings = initializationSettings(params.initializationOptions);
	const workspaceRoot = workspaceProjectRoot(params);
	const projectRoot = configuredProjectRoot(workspaceRoot, settings.zPath);
	const snapshot = refreshFunctionSnapshot({ projectRoot, documents: [] });

	return {
		projectRoot,
		workspaceRoot,
		snapshot,

		settings: settings,
		serverCapabilities: serverCapability(),
	};
}
