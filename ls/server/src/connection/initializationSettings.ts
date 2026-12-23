import type { ZLsSettings } from "./initialize";
import { isRecord } from "./isRecord";

const DEFAULT_Z_PATH = "~/.z";

const SHOW_PRIVATE_DEFAULT = false;

function readObject(value: unknown, key: string): Record<string, unknown> {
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
