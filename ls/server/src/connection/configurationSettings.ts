import { initializationSettings } from "./initializationSettings";
import type { ZLsSettings } from "./initialize";
import { isRecord } from "./isRecord";

export function configurationSettings(value: unknown): ZLsSettings {
	if (!isRecord(value)) {
		return initializationSettings({});
	}

	return initializationSettings(value["z-ls"]);
}
