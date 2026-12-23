import type { Func } from "../getFunctions/type";
import {
	type FunctionSnapshot,
	refreshFunctionSnapshot,
} from "../refreshFunctions/main";
import { serverCapability } from "../serverCapability/main";
import type { InitializeParams } from "../vscode_type";
import { configuredProjectRoot, workspaceProjectRoot } from "./projectRoot";

export type ZLsSettings = {
	readonly zPath: string;
	readonly completion: {
		showPrivateFunctions: boolean;
	};
};

const DEFAULT_Z_PATH = "~/.z";
const SHOW_PRIVATE_DEFAULT = false;

type UnknownRecord = Record<string, unknown>;

function isRecord(value: unknown): value is UnknownRecord {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readObject(value: unknown, key: string): UnknownRecord {
	if (!isRecord(value)) {
		return {};
	}

	const child = value[key];

	return isRecord(child) ? child : {};
}

function readString({
	value,
	key,
	defaultValue,
}: {
	readonly value: unknown;
	readonly key: string;
	readonly defaultValue: string;
}): string {
	if (!isRecord(value)) {
		return defaultValue;
	}

	const child = value[key];

	return typeof child === "string" ? child : defaultValue;
}

function readBoolean({
	value,
	key,
	defaultValue,
}: {
	readonly value: unknown;
	readonly key: string;
	readonly defaultValue: boolean;
}): boolean {
	if (!isRecord(value)) {
		return defaultValue;
	}

	const child = value[key];

	return typeof child === "boolean" ? child : defaultValue;
}

export function initializationSettings(value: unknown): ZLsSettings {
	const completion = readObject(value, "completion");

	return {
		zPath: readString({ value, key: "zPath", defaultValue: DEFAULT_Z_PATH }),
		completion: {
			showPrivateFunctions: readBoolean({
				value: completion,
				key: "showPrivateFunctions",
				defaultValue: SHOW_PRIVATE_DEFAULT,
			}),
		},
	};
}

export function configurationSettings(value: unknown): ZLsSettings {
	if (!isRecord(value)) {
		return initializationSettings({});
	}

	return initializationSettings(value["z-ls"]);
}

export function zInitialize(params: InitializeParams): {
	readonly projectRoot: string;
	readonly workspaceRoot: string;
	readonly snapshot: FunctionSnapshot;
	readonly functions: readonly Func[];
	readonly settings: ZLsSettings;
	readonly serverCapabilities: ReturnType<typeof serverCapability>;
} {
	const settings = initializationSettings(params.initializationOptions);
	const workspaceRoot = workspaceProjectRoot(params);
	const projectRoot = configuredProjectRoot(workspaceRoot, settings.zPath);
	const snapshot = refreshFunctionSnapshot({ projectRoot, documents: [] });

	return {
		projectRoot,
		workspaceRoot,
		snapshot,
		functions: snapshot.functions,
		settings: settings,
		serverCapabilities: serverCapability(),
	};
}
