import { initializationSettings } from "./initializationSettings";
import type { ZlsSettings } from "./initialize";
import { isRecord } from "./isRecord";

export function configurationSettings(value: unknown): ZlsSettings {
	if (!isRecord(value)) {
		return initializationSettings({});
	}

	return initializationSettings(value["z-ls"]);
}
