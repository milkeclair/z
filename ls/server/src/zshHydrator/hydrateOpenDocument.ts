import type { DocumentFingerprint, ZshHydrationEntry } from "./entry";
import { createZshFileHydration } from "./fileHydration";
import type { ZshHydrator } from "./hydrator";
import type { DocumentInput } from "./inputs";
import { sameFingerprint } from "./sameFingerprint";

export function hydrateOpenDocument({
	previous,
	input,
}: {
	readonly previous: ZshHydrator;
	readonly input: DocumentInput;
}): ZshHydrationEntry {
	const content = input.document.getText();
	const fingerprint: DocumentFingerprint = {
		kind: "document",
		content,
		version: input.document.version,
		length: content.length,
	};
	const cached = previous.files.get(input.relativePath);

	if (cached && sameFingerprint(cached.fingerprint, fingerprint)) {
		return cached;
	} else {
		return {
			...createZshFileHydration({
				sourceFile: input.absolutePath,
				file: input.relativePath,
				content,
				options: previous.options,
			}),
			fingerprint,
		};
	}
}
